from __future__ import annotations

import hashlib
import base64
import binascii
import hmac
import json
import os
import secrets
import sqlite3
import threading
import time
from datetime import datetime, timedelta, timezone
from typing import Callable

from fastapi import HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
from backend.database import columns as database_columns, is_postgres

SESSION_COOKIE = "eruditio_session"
SESSION_HOURS = 12
ONLINE_WINDOW = timedelta(minutes=3)
PBKDF2_ITERATIONS = 600_000
_attempt_lock = threading.Lock()
_attempts: dict[str, list[float]] = {}


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=256)


class SetupRequest(LoginRequest):
    display_name: str = Field(min_length=2, max_length=100)


class UserCreate(LoginRequest):
    display_name: str = Field(min_length=2, max_length=100)
    assigned_dataset_ids: list[str] = Field(default_factory=list, max_length=100)
    assigned_dataset_id: str | None = None


class DatasetAssignments(BaseModel):
    assigned_dataset_ids: list[str] = Field(min_length=1, max_length=100)


class AccountUpdate(BaseModel):
    display_name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=3, max_length=254)
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str | None = Field(default=None, min_length=14, max_length=256)


class ProfileImageUpdate(BaseModel):
    image: str = Field(max_length=350000)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def _verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt, expected = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(iterations))
        return hmac.compare_digest(actual, bytes.fromhex(expected))
    except (ValueError, TypeError):
        return False


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _client_key(request: Request, email: str) -> str:
    # Forwarded headers are client-controlled unless a trusted proxy is
    # explicitly configured. Use the direct peer address for rate limiting.
    address = request.client.host if request.client else "unknown"
    return f"{address}:{email.lower().strip()}"


def _rate_limited(key: str) -> bool:
    now = time.monotonic()
    with _attempt_lock:
        recent = [attempt for attempt in _attempts.get(key, []) if now - attempt < 900]
        _attempts[key] = recent
        return len(recent) >= 5


def _record_failure(key: str) -> None:
    with _attempt_lock:
        _attempts.setdefault(key, []).append(time.monotonic())


def _clear_failures(key: str) -> None:
    with _attempt_lock:
        _attempts.pop(key, None)


def initialize(conn: sqlite3.Connection) -> None:
    if not is_postgres(conn):
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS users (
              id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
              password_hash TEXT NOT NULL, display_name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin',
              active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, last_login_at TEXT,
              is_superuser INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS auth_sessions (
              token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at TEXT NOT NULL,
              created_at TEXT NOT NULL, FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_auth_sessions_expiry ON auth_sessions(expires_at);
        """)
        user_columns = {row[1] for row in conn.execute("PRAGMA table_info(users)")}
        if "last_seen_at" not in user_columns:
            conn.execute("ALTER TABLE users ADD COLUMN last_seen_at TEXT")
            conn.execute("UPDATE users SET last_seen_at=last_login_at")
        if "assigned_dataset_id" not in user_columns:
            conn.execute("ALTER TABLE users ADD COLUMN assigned_dataset_id TEXT")
        if "profile_image" not in user_columns:
            conn.execute("ALTER TABLE users ADD COLUMN profile_image TEXT")
        if "is_superuser" not in user_columns:
            conn.execute("ALTER TABLE users ADD COLUMN is_superuser INTEGER NOT NULL DEFAULT 0")
        conn.executescript("""
            CREATE TRIGGER IF NOT EXISTS protect_superuser_from_delete
            BEFORE DELETE ON users
            FOR EACH ROW
            WHEN OLD.is_superuser = 1
            BEGIN
              SELECT RAISE(ABORT, 'The superuser account cannot be deleted');
            END;
        """)
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS user_datasets (
              user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              dataset_id TEXT NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
              PRIMARY KEY(user_id,dataset_id)
            );
            CREATE INDEX IF NOT EXISTS idx_user_datasets_dataset ON user_datasets(dataset_id,user_id);
        """)
    email = os.getenv("ADMIN_EMAIL", "").strip().lower()
    password = os.getenv("ADMIN_PASSWORD", "")
    if email and password and not conn.execute("SELECT id FROM users WHERE email=?", (email,)).fetchone():
        conn.execute(
            "INSERT INTO users(email,password_hash,display_name,role,created_at,is_superuser) VALUES (?,?,?,?,?,TRUE)",
            (email, _hash_password(password), os.getenv("ADMIN_NAME", "Administrator").strip() or "Administrator", "admin", _utcnow().isoformat()),
        )
    if not conn.execute("SELECT 1 FROM users WHERE is_superuser=TRUE LIMIT 1").fetchone():
        if email:
            conn.execute("UPDATE users SET is_superuser=TRUE WHERE lower(email)=? AND role='admin'", (email,))
        if not conn.execute("SELECT 1 FROM users WHERE is_superuser=TRUE LIMIT 1").fetchone():
            conn.execute(
                "UPDATE users SET is_superuser=TRUE WHERE id=("
                "SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1)"
            )


def production_config_errors() -> list[str]:
    if os.getenv("APP_ENV", "development").lower() != "production":
        return []
    errors = []
    if os.getenv("AUTH_ENABLED", "true").lower() not in {"1", "true", "yes", "on"}:
        errors.append("AUTH_ENABLED must be true")
    if not os.getenv("ADMIN_EMAIL"):
        errors.append("ADMIN_EMAIL is required")
    if len(os.getenv("ADMIN_PASSWORD", "")) < 14:
        errors.append("ADMIN_PASSWORD must contain at least 14 characters")
    vercel_origin = f"https://{os.getenv('VERCEL_URL', '').strip().strip('/')}" if os.getenv("VERCEL_URL", "").strip() else ""
    if not os.getenv("ALLOWED_ORIGINS") and not vercel_origin:
        errors.append("ALLOWED_ORIGINS is required")
    if not os.getenv("ALLOWED_HOSTS") and not os.getenv("VERCEL_URL"):
        errors.append("ALLOWED_HOSTS is required")
    return errors


def register(app, db: Callable[[], sqlite3.Connection], frontend_dir) -> None:
    auth_enabled = os.getenv("AUTH_ENABLED", "true").lower() in {"1", "true", "yes", "on"}
    secure_cookie = os.getenv("APP_ENV", "development").lower() == "production" or os.getenv("COOKIE_SECURE", "false").lower() == "true"

    def current_user(request: Request):
        if not auth_enabled:
            return {"id": 0, "email": "local@eruditio", "display_name": "Local user", "role": "admin", "is_superuser": False}
        token = request.cookies.get(SESSION_COOKIE)
        if not token:
            return None
        with db() as conn:
            row = conn.execute(
                "SELECT u.id,u.email,u.display_name,u.role,u.assigned_dataset_id,u.is_superuser FROM auth_sessions s JOIN users u ON u.id=s.user_id "
                "WHERE s.token_hash=? AND s.expires_at>? AND u.active=TRUE",
                (_token_hash(token), _utcnow().isoformat()),
            ).fetchone()
            if not row:
                return None
            result = dict(row)
            result["is_superuser"] = bool(result["is_superuser"])
            result["assigned_dataset_ids"] = [item[0] for item in conn.execute(
                "SELECT dataset_id FROM user_datasets WHERE user_id=? ORDER BY dataset_id", (result["id"],)
            )]
            if not result["assigned_dataset_ids"] and result.get("assigned_dataset_id"):
                result["assigned_dataset_ids"] = [result["assigned_dataset_id"]]
        return result

    @app.middleware("http")
    async def authentication(request: Request, call_next):
        path = request.url.path
        public = path.startswith("/auth/") or path in {
            "/login", "/login.html", "/api/health", "/favicon.ico",
            "/api/cron/import-worker", "/about.html", "/privacy.html", "/terms.html", "/help.html",
        }
        is_asset = path.rsplit(".", 1)[-1].lower() in {"css", "js", "png", "jpg", "jpeg", "webp", "svg", "ico", "woff", "woff2"}
        user = current_user(request)
        request.state.user = user
        if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
            origin = request.headers.get("origin")
            configured = {item.strip().rstrip("/") for item in os.getenv("ALLOWED_ORIGINS", "http://127.0.0.1:8000,http://localhost:8000").split(",") if item.strip()}
            vercel_url = os.getenv("VERCEL_URL", "").strip().strip("/").split("/", 1)[0]
            if vercel_url:
                configured.add(f"https://{vercel_url}")
            if origin and origin.rstrip("/") not in configured:
                return JSONResponse({"detail": "Untrusted request origin"}, status_code=403)
        if auth_enabled and not user and not public and not is_asset:
            if path.startswith("/api/"):
                response = JSONResponse({"detail": "Authentication required"}, status_code=401)
            else:
                response = FileResponse(frontend_dir / "login.html", headers={"Cache-Control": "no-store"})
        elif user and user.get("role") == "data_capturer" and path.startswith("/api/"):
            record_item = bool(__import__("re").fullmatch(r"/api/records/\d+", path))
            permitted = (
                (request.method == "GET" and path in {"/api/datasets", "/api/locations", "/api/records", "/api/capture/summary", "/api/stats", "/api/imports"})
                or (request.method == "POST" and path in {"/api/records", "/api/form-responses", "/api/records/submit"})
                or (request.method in {"PUT", "DELETE"} and record_item)
            )
            response = await call_next(request) if permitted else JSONResponse({"detail": "Data capturers may only manage their assigned records"}, status_code=403)
        else:
            response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        response.headers.setdefault("Content-Security-Policy", "default-src 'self'; frame-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self' 'unsafe-inline'; connect-src 'self'")
        if os.getenv("APP_ENV", "development").lower() == "production":
            response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return response

    @app.get("/login", include_in_schema=False)
    def login_page(request: Request):
        if current_user(request):
            return FileResponse(frontend_dir / "index.html")
        return FileResponse(frontend_dir / "login.html", headers={"Cache-Control": "no-store"})

    @app.get("/auth/status")
    def auth_status():
        with db() as conn:
            has_users = bool(conn.execute("SELECT 1 FROM users LIMIT 1").fetchone())
        return {"enabled": auth_enabled, "setup_required": auth_enabled and not has_users}

    @app.post("/auth/setup", status_code=201)
    def setup(payload: SetupRequest):
        if os.getenv("APP_ENV", "development").lower() == "production":
            raise HTTPException(404, "Not found")
        if len(payload.password) < 14:
            raise HTTPException(422, "Use a password containing at least 14 characters")
        with db() as conn:
            if conn.execute("SELECT 1 FROM users LIMIT 1").fetchone():
                raise HTTPException(409, "Initial setup is already complete")
            conn.execute(
                "INSERT INTO users(email,password_hash,display_name,role,created_at,is_superuser) VALUES (?,?,?,?,?,TRUE)",
                (payload.email.strip().lower(), _hash_password(payload.password), payload.display_name.strip(), "admin", _utcnow().isoformat()),
            )
        return {"status": "created"}

    @app.post("/auth/login")
    def login(payload: LoginRequest, request: Request):
        key = _client_key(request, payload.email)
        if _rate_limited(key):
            raise HTTPException(429, "Too many sign-in attempts. Try again in 15 minutes.")
        with db() as conn:
            row = conn.execute("SELECT * FROM users WHERE email=? AND active=TRUE", (payload.email.strip().lower(),)).fetchone()
            if not row or not _verify_password(payload.password, row["password_hash"]):
                _record_failure(key)
                raise HTTPException(401, "Invalid email or password")
            token = secrets.token_urlsafe(48)
            now = _utcnow()
            conn.execute("DELETE FROM auth_sessions WHERE expires_at<=?", (now.isoformat(),))
            conn.execute("INSERT INTO auth_sessions(token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)", (_token_hash(token), row["id"], (now + timedelta(hours=SESSION_HOURS)).isoformat(), now.isoformat()))
            conn.execute("UPDATE users SET last_login_at=? WHERE id=?", (now.isoformat(), row["id"]))
            if "last_seen_at" in database_columns(conn, "users"):
                conn.execute("UPDATE users SET last_seen_at=? WHERE id=?", (now.isoformat(), row["id"]))
        _clear_failures(key)
        response = JSONResponse({"user": {"email": row["email"], "display_name": row["display_name"], "role": row["role"], "is_superuser": bool(row["is_superuser"])}})
        response.set_cookie(SESSION_COOKIE, token, max_age=SESSION_HOURS * 3600, httponly=True, secure=secure_cookie, samesite="strict", path="/")
        return response

    @app.post("/auth/logout")
    def logout(request: Request):
        token = request.cookies.get(SESSION_COOKIE)
        if token:
            with db() as conn:
                if "last_seen_at" in database_columns(conn, "users"):
                    now = _utcnow().isoformat()
                    conn.execute(
                        "UPDATE users SET last_seen_at=? WHERE id IN "
                        "(SELECT user_id FROM auth_sessions WHERE token_hash=? AND expires_at>?)",
                        (now, _token_hash(token), now),
                    )
                conn.execute("DELETE FROM auth_sessions WHERE token_hash=?", (_token_hash(token),))
        response = JSONResponse({"status": "signed_out"})
        response.delete_cookie(SESSION_COOKIE, path="/", secure=secure_cookie, httponly=True, samesite="strict")
        return response

    @app.post("/auth/heartbeat")
    def heartbeat(request: Request):
        user = current_user(request)
        if not user:
            raise HTTPException(401, "Authentication required")
        with db() as conn:
            if "last_seen_at" not in database_columns(conn, "users"):
                return {"status": "unavailable"}
            now = _utcnow().isoformat()
            conn.execute("UPDATE users SET last_seen_at=? WHERE id=?", (now, user["id"]))
        return {"status": "online", "last_seen_at": now}

    @app.get("/auth/me")
    def me(request: Request):
        user = current_user(request)
        if not user:
            raise HTTPException(401, "Authentication required")
        with db() as conn:
            row = conn.execute("SELECT profile_image FROM users WHERE id=?", (user["id"],)).fetchone()
        return {"user": {**user, "profile_image": row[0] if row else None}}

    @app.put("/auth/profile-image")
    def update_profile_image(payload: ProfileImageUpdate, request: Request):
        user = current_user(request)
        if not user or user["role"] != "admin":
            raise HTTPException(403, "Administrator access required")
        if payload.image:
            prefix = "data:image/jpeg;base64,"
            if not payload.image.startswith(prefix):
                raise HTTPException(422, "Upload a JPEG profile image")
            try:
                image = base64.b64decode(payload.image[len(prefix):], validate=True)
            except (ValueError, binascii.Error) as error:
                raise HTTPException(422, "Invalid profile image") from error
            if not image.startswith(b"\xff\xd8\xff") or not image.endswith(b"\xff\xd9"):
                raise HTTPException(422, "Invalid JPEG profile image")
        with db() as conn:
            conn.execute("UPDATE users SET profile_image=? WHERE id=?", (payload.image or None, user["id"]))
        return {"profile_image": payload.image or None}

    @app.put("/auth/account")
    def update_account(payload: AccountUpdate, request: Request):
        user = current_user(request)
        if not user or user["role"] != "admin":
            raise HTTPException(403, "Administrator access required")
        name, email = payload.display_name.strip(), payload.email.strip().lower()
        if len(name) < 2 or "@" not in email or any(char.isspace() for char in email):
            raise HTTPException(422, "Enter a full name and valid email address")
        key = _client_key(request, user["email"])
        if _rate_limited(key):
            raise HTTPException(429, "Too many attempts. Try again in 15 minutes.")
        with db() as conn:
            row = conn.execute("SELECT password_hash FROM users WHERE id=?", (user["id"],)).fetchone()
            if not row or not _verify_password(payload.current_password, row["password_hash"]):
                _record_failure(key)
                raise HTTPException(401, "Current password is incorrect")
            password_hash = _hash_password(payload.new_password) if payload.new_password else row["password_hash"]
            try:
                conn.execute("UPDATE users SET display_name=?,email=?,password_hash=? WHERE id=?", (name, email, password_hash, user["id"]))
            except sqlite3.IntegrityError as error:
                raise HTTPException(409, "A user with that email already exists") from error
            if payload.new_password or email != user["email"]:
                conn.execute("DELETE FROM auth_sessions WHERE user_id=? AND token_hash<>?", (user["id"], _token_hash(request.cookies.get(SESSION_COOKIE, ""))))
        _clear_failures(key)
        return {"user": {**user, "display_name": name, "email": email}}

    @app.get("/auth/users")
    def list_users(request: Request):
        user = current_user(request)
        if not user or user["role"] != "admin":
            raise HTTPException(403, "Administrator access required")
        with db() as conn:
            presence_available = "last_seen_at" in database_columns(conn, "users")
            last_seen_field = "u.last_seen_at" if presence_available else "NULL"
            now = _utcnow()
            users = [dict(row) for row in conn.execute(
                "SELECT u.id,u.email,u.display_name,u.role,u.active,u.is_superuser,u.assigned_dataset_id,u.created_at,u.last_login_at,u.profile_image,"
                f"{last_seen_field} AS last_seen_at, "
                "EXISTS(SELECT 1 FROM auth_sessions s WHERE s.user_id=u.id AND s.expires_at>?) AS has_session "
                "FROM users u ORDER BY u.display_name,u.email", (now.isoformat(),),
            )]
            for item in users:
                has_session = item.pop("has_session")
                item["presence_available"] = presence_available
                item["is_online"] = bool(item["active"] and has_session and item["last_seen_at"]
                                         and item["last_seen_at"] >= (now - ONLINE_WINDOW).isoformat())
                item["is_superuser"] = bool(item["is_superuser"])
                item["assigned_dataset_ids"] = [row[0] for row in conn.execute(
                    "SELECT dataset_id FROM user_datasets WHERE user_id=? ORDER BY dataset_id", (item["id"],)
                )]
                if not item["assigned_dataset_ids"] and item.get("assigned_dataset_id"):
                    item["assigned_dataset_ids"] = [item["assigned_dataset_id"]]
            return users

    @app.delete("/auth/admins/{user_id}")
    def delete_admin(user_id: int, request: Request):
        user = current_user(request)
        if not user or user["role"] != "admin" or not user.get("is_superuser"):
            raise HTTPException(403, "Only the protected account owner can delete administrators")
        with db() as conn:
            target = conn.execute(
                "SELECT id,is_superuser FROM users WHERE id=? AND role='admin'", (user_id,)
            ).fetchone()
            if not target:
                raise HTTPException(404, "Administrator not found")
            if target["is_superuser"] or target["id"] == user["id"]:
                raise HTTPException(403, "The protected account cannot be deleted")
            # Revoke access explicitly, including databases without cascading FKs.
            # Keep record ownership IDs and stored dataset records intact.
            conn.execute("DELETE FROM auth_sessions WHERE user_id=?", (user_id,))
            conn.execute("DELETE FROM user_datasets WHERE user_id=?", (user_id,))
            conn.execute("DELETE FROM users WHERE id=? AND is_superuser=FALSE", (user_id,))
        return {"deleted": True, "id": user_id}

    @app.post("/auth/admins", status_code=201)
    def create_admin(payload: SetupRequest, request: Request):
        user = current_user(request)
        if not user or user["role"] != "admin":
            raise HTTPException(403, "Administrator access required")
        if len(payload.password) < 14:
            raise HTTPException(422, "Use a password containing at least 14 characters")
        name = payload.display_name.strip()
        email = payload.email.strip().lower()
        if len(name) < 2 or "@" not in email:
            raise HTTPException(422, "Enter a full name and valid email address")
        with db() as conn:
            try:
                cursor = conn.execute(
                    "INSERT INTO users(email,password_hash,display_name,role,created_at) VALUES (?,?,?,?,?)",
                    (email, _hash_password(payload.password), name, "admin", _utcnow().isoformat()),
                )
            except sqlite3.IntegrityError as error:
                raise HTTPException(409, "A user with that email already exists") from error
        return {"id": cursor.lastrowid, "email": email, "display_name": name, "role": "admin"}

    @app.post("/auth/users", status_code=201)
    def create_user(payload: UserCreate, request: Request):
        user = current_user(request)
        if not user or user["role"] != "admin":
            raise HTTPException(403, "Administrator access required")
        if len(payload.password) < 14:
            raise HTTPException(422, "Use a password containing at least 14 characters")
        assigned_ids = list(dict.fromkeys(payload.assigned_dataset_ids or ([payload.assigned_dataset_id] if payload.assigned_dataset_id else [])))
        if not assigned_ids:
            raise HTTPException(422, "Assign at least one dataset")
        with db() as conn:
            existing = {row[0] for row in conn.execute(
                f"SELECT id FROM datasets WHERE id IN ({','.join('?' for _ in assigned_ids)})", assigned_ids
            )}
            if existing != set(assigned_ids):
                missing = [dataset_id for dataset_id in assigned_ids if dataset_id not in existing]
                raise HTTPException(422, f"Dataset not found: {', '.join(missing)}. Refresh the dashboard and try again.")
            try:
                cursor = conn.execute(
                    "INSERT INTO users(email,password_hash,display_name,role,assigned_dataset_id,created_at) VALUES (?,?,?,?,?,?)",
                    (payload.email.strip().lower(), _hash_password(payload.password), payload.display_name.strip(), "data_capturer", assigned_ids[0], _utcnow().isoformat()),
                )
            except sqlite3.IntegrityError as error:
                raise HTTPException(409, "A user with that email already exists") from error
            conn.executemany("INSERT INTO user_datasets(user_id,dataset_id) VALUES (?,?)", [(cursor.lastrowid, dataset_id) for dataset_id in assigned_ids])
        return {"id": cursor.lastrowid, "email": payload.email.strip().lower(), "display_name": payload.display_name.strip(), "role": "data_capturer", "assigned_dataset_id": assigned_ids[0], "assigned_dataset_ids": assigned_ids}

    @app.put("/auth/users/{user_id}/datasets")
    def update_user_datasets(user_id: int, payload: DatasetAssignments, request: Request):
        user = current_user(request)
        if not user or user["role"] != "admin":
            raise HTTPException(403, "Administrator access required")
        assigned_ids = list(dict.fromkeys(payload.assigned_dataset_ids))
        if not assigned_ids:
            raise HTTPException(422, "Assign at least one dataset")
        with db() as conn:
            capturer = conn.execute("SELECT id FROM users WHERE id=? AND role='data_capturer'", (user_id,)).fetchone()
            if not capturer:
                raise HTTPException(404, "Data capturer not found")
            existing = {row[0] for row in conn.execute(
                f"SELECT id FROM datasets WHERE id IN ({','.join('?' for _ in assigned_ids)})", assigned_ids
            )}
            if existing != set(assigned_ids):
                missing = [dataset_id for dataset_id in assigned_ids if dataset_id not in existing]
                raise HTTPException(422, f"Dataset not found: {', '.join(missing)}. Refresh the dashboard and try again.")
            conn.execute("DELETE FROM user_datasets WHERE user_id=?", (user_id,))
            conn.executemany("INSERT INTO user_datasets(user_id,dataset_id) VALUES (?,?)", [(user_id, dataset_id) for dataset_id in assigned_ids])
            conn.execute("UPDATE users SET assigned_dataset_id=? WHERE id=?", (assigned_ids[0], user_id))
        return {"id": user_id, "assigned_dataset_id": assigned_ids[0], "assigned_dataset_ids": assigned_ids}

    @app.get("/auth/capture-dashboard")
    def capture_dashboard(request: Request):
        user = current_user(request)
        if not user or user["role"] != "admin":
            raise HTTPException(403, "Administrator access required")
        with db() as conn:
            rows = [dict(row) for row in conn.execute(
                "SELECT u.id,u.display_name,u.email,u.active,u.assigned_dataset_id, "
                "COALESCE((SELECT GROUP_CONCAT(d.name, ', ') FROM user_datasets ud JOIN datasets d ON d.id=ud.dataset_id WHERE ud.user_id=u.id), d.name) dataset_name, "
                "COUNT(r.id) total_records, "
                "SUM(CASE WHEN r.capture_status='draft' THEN 1 ELSE 0 END) draft_records, "
                "SUM(CASE WHEN r.capture_status='submitted' THEN 1 ELSE 0 END) submitted_records, "
                "MAX(COALESCE(r.captured_at,r.submitted_at,r.session_date)) last_capture_at "
                "FROM users u LEFT JOIN datasets d ON d.id=u.assigned_dataset_id "
                "LEFT JOIN records r ON r.created_by_user_id=u.id "
                "WHERE u.role='data_capturer' GROUP BY u.id,d.name ORDER BY u.display_name,u.email"
            ).fetchall()]
            for item in rows:
                item["assigned_dataset_ids"] = [row[0] for row in conn.execute(
                    "SELECT dataset_id FROM user_datasets WHERE user_id=? ORDER BY dataset_id", (item["id"],)
                )]
                if not item["assigned_dataset_ids"] and item.get("assigned_dataset_id"):
                    item["assigned_dataset_ids"] = [item["assigned_dataset_id"]]
        return [dict(row) for row in rows]

    @app.get("/auth/users/{user_id}/captured-records")
    def captured_records(user_id: int, request: Request):
        user = current_user(request)
        if not user or user["role"] != "admin":
            raise HTTPException(403, "Administrator access required")
        with db() as conn:
            capturer = conn.execute(
                "SELECT id,display_name,email,assigned_dataset_id FROM users WHERE id=? AND role='data_capturer'", (user_id,)
            ).fetchone()
            if not capturer:
                raise HTTPException(404, "Data capturer not found")
            capturer = dict(capturer)
            capturer["assigned_dataset_ids"] = [row[0] for row in conn.execute(
                "SELECT dataset_id FROM user_datasets WHERE user_id=? ORDER BY dataset_id", (user_id,)
            )]
            if not capturer["assigned_dataset_ids"] and capturer.get("assigned_dataset_id"):
                capturer["assigned_dataset_ids"] = [capturer["assigned_dataset_id"]]
            records = conn.execute(
                "SELECT id,learner_name,learner_surname,id_number,session_number,province,session_date,"
                "capture_status,captured_at,submitted_at,dataset_id FROM records "
                "WHERE created_by_user_id=? ORDER BY COALESCE(captured_at,submitted_at,session_date) DESC,id DESC LIMIT 1000", (user_id,)
            ).fetchall()
        return {"capturer": capturer, "records": [dict(row) for row in records]}

    @app.get("/auth/users/{user_id}/captured-records/details")
    def captured_record_details(user_id: int, request: Request, limit: int = Query(1000, ge=1, le=5000), offset: int = Query(0, ge=0)):
        user = current_user(request)
        if not user or user["role"] != "admin":
            raise HTTPException(403, "Administrator access required")
        with db() as conn:
            if not conn.execute("SELECT 1 FROM users WHERE id=? AND role='data_capturer'", (user_id,)).fetchone():
                raise HTTPException(404, "Data capturer not found")
            rows = conn.execute(
                "SELECT * FROM records WHERE created_by_user_id=? "
                "ORDER BY COALESCE(captured_at,submitted_at,session_date) DESC,id DESC LIMIT ? OFFSET ?",
                (user_id, limit, offset),
            ).fetchall()
        output = []
        for row in rows:
            item = dict(row)
            try:
                item = {**json.loads(item.get("raw_json") or "{}"), **item}
            except (json.JSONDecodeError, TypeError):
                pass
            output.append(item)
        return output
