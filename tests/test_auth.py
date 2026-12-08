import importlib
import os
import sqlite3
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend import auth


def auth_client(tmp_path, monkeypatch):
    monkeypatch.setenv("AUTH_ENABLED", "true")
    monkeypatch.setenv("APP_ENV", "development")
    database = tmp_path / "auth.db"

    def db():
        conn = sqlite3.connect(database)
        conn.row_factory = sqlite3.Row
        return conn

    with db() as conn:
        conn.execute("CREATE TABLE datasets (id TEXT PRIMARY KEY, name TEXT NOT NULL)")
        conn.execute("INSERT INTO datasets(id,name) VALUES ('default','Default dataset')")
        conn.execute(
            "CREATE TABLE records (id INTEGER PRIMARY KEY, created_by_user_id INTEGER, "
            "capture_status TEXT, captured_at TEXT, submitted_at TEXT, session_date TEXT)"
        )
        auth.initialize(conn)
    app = FastAPI()
    auth.register(app, db, tmp_path)

    @app.get("/api/private")
    def private():
        return {"ok": True}

    return TestClient(app)


def test_setup_login_logout_flow(tmp_path, monkeypatch):
    client = auth_client(tmp_path, monkeypatch)
    assert client.get("/api/private").status_code == 401
    assert client.get("/auth/status").json()["setup_required"] is True
    created = client.post("/auth/setup", json={"display_name": "Test Admin", "email": "admin@example.com", "password": "a-secure-test-password"})
    assert created.status_code == 201
    signed_in = client.post("/auth/login", json={"email": "admin@example.com", "password": "a-secure-test-password"})
    assert signed_in.status_code == 200
    assert "HttpOnly" in signed_in.headers["set-cookie"]
    assert client.get("/api/private").status_code == 200
    assert client.post("/auth/logout").status_code == 200
    assert client.get("/api/private").status_code == 401


def test_initial_admin_is_protected_from_deletion(tmp_path, monkeypatch):
    client = auth_client(tmp_path, monkeypatch)
    account = {"display_name": "Super Admin", "email": "super@example.com", "password": "a-secure-test-password"}
    assert client.post("/auth/setup", json=account).status_code == 201
    assert client.post("/auth/login", json=account).status_code == 200
    assert client.get("/auth/me").json()["user"]["is_superuser"] is True

    other_admin = {
        "display_name": "Other Admin",
        "email": "other@example.com",
        "password": "another-secure-password",
    }
    created = client.post("/auth/admins", json=other_admin)
    assert created.status_code == 201
    users = client.get("/auth/users").json()
    assert next(user for user in users if user["email"] == "other@example.com")["is_superuser"] is False

    with sqlite3.connect(tmp_path / "auth.db") as conn:
        conn.execute("DELETE FROM users WHERE id=?", (created.json()["id"],))
        with pytest.raises(sqlite3.IntegrityError, match="superuser account cannot be deleted"):
            conn.execute("DELETE FROM users WHERE email=?", ("super@example.com",))


def test_only_owner_can_delete_admins_and_sessions_are_revoked(tmp_path, monkeypatch):
    client = auth_client(tmp_path, monkeypatch)
    owner = {"display_name": "Owner", "email": "owner@example.com", "password": "owner-secure-password"}
    other = {"display_name": "Other", "email": "other@example.com", "password": "other-secure-password"}
    assert client.post("/auth/setup", json=owner).status_code == 201
    assert client.post("/auth/login", json=owner).status_code == 200
    owner_id = client.get("/auth/me").json()["user"]["id"]
    other_id = client.post("/auth/admins", json=other).json()["id"]
    assert client.post("/auth/login", json=other).status_code == 200
    other_session = client.cookies.get(auth.SESSION_COOKIE)
    assert client.delete(f"/auth/admins/{owner_id}").status_code == 403
    assert client.delete(f"/auth/admins/{other_id}").status_code == 403
    assert client.post("/auth/login", json=owner).status_code == 200
    assert client.delete(f"/auth/admins/{owner_id}").status_code == 403
    with sqlite3.connect(tmp_path / "auth.db") as conn:
        conn.execute("INSERT INTO records(id,created_by_user_id,capture_status) VALUES (1,?,'submitted')", (other_id,))
        conn.execute("INSERT INTO user_datasets(user_id,dataset_id) VALUES (?,'default')", (other_id,))
    assert client.delete(f"/auth/admins/{other_id}").json() == {"deleted": True, "id": other_id}
    assert all(user["id"] != other_id for user in client.get("/auth/users").json())
    assert client.delete(f"/auth/admins/{other_id}").status_code == 404
    with sqlite3.connect(tmp_path / "auth.db") as conn:
        assert conn.execute("SELECT COUNT(*) FROM auth_sessions WHERE user_id=?", (other_id,)).fetchone()[0] == 0
        assert conn.execute("SELECT COUNT(*) FROM user_datasets WHERE user_id=?", (other_id,)).fetchone()[0] == 0
        assert conn.execute("SELECT created_by_user_id FROM records WHERE id=1").fetchone()[0] == other_id
    client.cookies.set(auth.SESSION_COOKIE, other_session)
    assert client.get("/auth/me").status_code == 401
    assert client.post("/auth/login", json=other).status_code == 401


def test_capturer_and_anonymous_cannot_delete_administrators(tmp_path, monkeypatch):
    client = auth_client(tmp_path, monkeypatch)
    assert client.delete("/auth/admins/1").status_code == 403
    owner = {"display_name": "Owner", "email": "owner@example.com", "password": "owner-secure-password"}
    client.post("/auth/setup", json=owner)
    client.post("/auth/login", json=owner)
    created = client.post("/auth/users", json={"display_name": "Capturer", "email": "capturer@example.com", "password": "capturer-secure-password", "assigned_dataset_ids": ["default"]})
    assert created.status_code == 201
    assert client.delete(f"/auth/admins/{created.json()['id']}").status_code == 404
    client.post("/auth/login", json={"email": "capturer@example.com", "password": "capturer-secure-password"})
    assert client.delete("/auth/admins/1").status_code == 403


def test_configured_admin_is_created_as_superuser(tmp_path, monkeypatch):
    monkeypatch.setenv("ADMIN_EMAIL", "configured@example.com")
    monkeypatch.setenv("ADMIN_PASSWORD", "configured-admin-password")
    client = auth_client(tmp_path, monkeypatch)
    credentials = {"email": "configured@example.com", "password": "configured-admin-password"}
    assert client.post("/auth/login", json=credentials).status_code == 200
    assert client.get("/auth/me").json()["user"]["is_superuser"] is True


def test_initialize_protects_existing_first_admin(tmp_path, monkeypatch):
    monkeypatch.delenv("ADMIN_EMAIL", raising=False)
    monkeypatch.delenv("ADMIN_PASSWORD", raising=False)
    database = tmp_path / "legacy-auth.db"
    with sqlite3.connect(database) as conn:
        conn.execute("CREATE TABLE datasets (id TEXT PRIMARY KEY, name TEXT NOT NULL)")
        conn.execute(
            "CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, "
            "display_name TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, "
            "created_at TEXT NOT NULL, last_login_at TEXT)"
        )
        conn.execute(
            "INSERT INTO users(id,email,password_hash,display_name,role,created_at) "
            "VALUES (1,'first@example.com','hash','First Admin','admin','now')"
        )
        auth.initialize(conn)
        row = conn.execute("SELECT is_superuser FROM users WHERE id=1").fetchone()
        assert row[0] == 1
        with pytest.raises(sqlite3.IntegrityError, match="superuser account cannot be deleted"):
            conn.execute("DELETE FROM users WHERE id=1")


def test_setup_requires_long_password(tmp_path, monkeypatch):
    client = auth_client(tmp_path, monkeypatch)
    response = client.post("/auth/setup", json={"display_name": "Test Admin", "email": "admin@example.com", "password": "shortpass"})
    assert response.status_code == 422


def test_capture_dashboard_returns_data_capturers(tmp_path, monkeypatch):
    client = auth_client(tmp_path, monkeypatch)
    created = client.post(
        "/auth/setup",
        json={"display_name": "Test Admin", "email": "admin@example.com", "password": "a-secure-test-password"},
    )
    assert created.status_code == 201
    signed_in = client.post("/auth/login", json={"email": "admin@example.com", "password": "a-secure-test-password"})
    assert signed_in.status_code == 200
    user = client.post(
        "/auth/users",
        json={
            "display_name": "Test Capturer",
            "email": "capturer@example.com",
            "password": "another-secure-test-password",
            "assigned_dataset_ids": ["default"],
        },
    )
    assert user.status_code == 201

    dashboard = client.get("/auth/capture-dashboard")
    assert dashboard.status_code == 200
    assert dashboard.json()[0]["display_name"] == "Test Capturer"
    assert dashboard.json()[0]["dataset_name"] == "Default dataset"


def test_login_rate_limit_ignores_spoofed_forwarded_for(tmp_path, monkeypatch):
    client = auth_client(tmp_path, monkeypatch)
    response = client.post(
        "/auth/login", json={"email": "admin@example.com", "password": "wrong-password"},
        headers={"X-Forwarded-For": "203.0.113.10"},
    )
    assert response.status_code == 401
    first_key = next(iter(auth._attempts))

    response = client.post(
        "/auth/login", json={"email": "admin@example.com", "password": "wrong-password"},
        headers={"X-Forwarded-For": "198.51.100.42"},
    )
    assert response.status_code == 401
    second_key = next(iter(auth._attempts))

    assert first_key == second_key
    assert first_key.startswith("testclient:")
    auth._attempts.clear()

def test_admin_can_create_another_admin(tmp_path, monkeypatch):
    client = auth_client(tmp_path, monkeypatch)
    initial = {"display_name": "First Admin", "email": "first@example.com", "password": "a-secure-test-password"}
    new = {"display_name": "Second Admin", "email": "SECOND@example.com", "password": "another-secure-password"}
    assert client.post('/auth/admins', json=new).status_code == 403
    assert client.post('/auth/setup', json=initial).status_code == 201
    assert client.post('/auth/login', json=initial).status_code == 200
    assert client.post('/auth/admins', json={**new, 'password': 'shortpass'}).status_code == 422
    created = client.post('/auth/admins', json=new)
    assert created.status_code == 201
    assert created.json()['role'] == 'admin'
    assert created.json()['email'] == 'second@example.com'
    assert 'password' not in created.json()
    assert client.post('/auth/admins', json=new).status_code == 409
    client.post('/auth/logout')
    assert client.post('/auth/login', json=new).status_code == 200
    assert client.get('/auth/users').status_code == 200
    assert client.post('/auth/users', json={**initial, 'email': 'capturer@example.com', 'assigned_dataset_ids': ['default']}).status_code == 201
    client.post('/auth/logout')
    assert client.post('/auth/login', json={**initial, 'email': 'capturer@example.com'}).status_code == 200
    assert client.post('/auth/admins', json={**new, 'email': 'third@example.com'}).status_code == 403
    assert client.get('/auth/users').status_code == 403

def test_administrator_presence_expires_refreshes_and_clears_on_logout(tmp_path, monkeypatch):
    now = datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc)
    monkeypatch.setattr(auth, "_utcnow", lambda: now)
    client = auth_client(tmp_path, monkeypatch)
    first = {"display_name": "First Admin", "email": "first@example.com", "password": "a-secure-test-password"}
    second = {"display_name": "Second Admin", "email": "second@example.com", "password": "another-secure-password"}
    assert client.post('/auth/heartbeat').status_code == 401
    assert client.get('/auth/users').status_code == 403
    assert client.post('/auth/setup', json=first).status_code == 201
    assert client.post('/auth/login', json=first).status_code == 200
    assert client.post('/auth/admins', json=second).status_code == 201

    users = {item['email']: item for item in client.get('/auth/users').json()}
    assert users[first['email']]['is_online'] is True
    assert users[first['email']]['last_seen_at'] == now.isoformat()
    assert users[second['email']]['is_online'] is False
    assert users[second['email']]['last_seen_at'] is None
    assert 'has_session' not in users[first['email']]
    assert 'password_hash' not in users[first['email']]

    now += timedelta(minutes=4)
    users = {item['email']: item for item in client.get('/auth/users').json()}
    assert users[first['email']]['is_online'] is False
    heartbeat = client.post('/auth/heartbeat')
    assert heartbeat.status_code == 200
    assert heartbeat.json()['last_seen_at'] == now.isoformat()
    assert client.get('/auth/users').json()[0]['is_online'] is True

    observer = TestClient(client.app)
    assert observer.post('/auth/login', json=second).status_code == 200
    now += timedelta(seconds=30)
    assert client.post('/auth/logout').status_code == 200
    users = {item['email']: item for item in observer.get('/auth/users').json()}
    assert users[first['email']]['is_online'] is False
    assert users[first['email']]['last_seen_at'] == now.isoformat()
    assert users[second['email']]['is_online'] is True
    with sqlite3.connect(tmp_path / 'auth.db') as conn:
        conn.execute("UPDATE auth_sessions SET expires_at=?", ((now - timedelta(seconds=1)).isoformat(),))
    assert observer.post('/auth/heartbeat').status_code == 401


def test_presence_is_unavailable_until_hosted_migration_is_applied(tmp_path, monkeypatch):
    client = auth_client(tmp_path, monkeypatch)
    account = {"display_name": "Admin", "email": "admin@example.com", "password": "a-secure-test-password"}
    assert client.post('/auth/setup', json=account).status_code == 201
    assert client.post('/auth/login', json=account).status_code == 200
    with sqlite3.connect(tmp_path / 'auth.db') as conn:
        conn.execute("ALTER TABLE users DROP COLUMN last_seen_at")
    assert client.post('/auth/heartbeat').json()['status'] == 'unavailable'
    listed = client.get('/auth/users').json()[0]
    assert listed['presence_available'] is False
    assert listed['is_online'] is False
    assert client.post('/auth/logout').status_code == 200
    assert client.post('/auth/login', json=account).status_code == 200


def test_admin_updates_own_account(tmp_path, monkeypatch):
    client = auth_client(tmp_path, monkeypatch)
    original = {'display_name': 'First Admin', 'email': 'first@example.com', 'password': 'a-secure-test-password'}
    update = {'display_name': 'Updated Admin', 'email': 'updated@example.com', 'current_password': original['password'], 'new_password': 'new-secure-test-password'}
    assert client.put('/auth/account', json=update).status_code == 403
    client.post('/auth/setup', json=original)
    client.post('/auth/login', json=original)
    assert client.put('/auth/account', json={**update, 'current_password': 'incorrect'}).status_code == 401
    assert client.put('/auth/account', json={**update, 'new_password': 'short'}).status_code == 422
    assert client.post('/auth/admins', json={**original, 'email': 'taken@example.com'}).status_code == 201
    assert client.put('/auth/account', json={**update, 'email': 'taken@example.com'}).status_code == 409
    assert client.put('/auth/account', json=update).status_code == 200
    assert client.get('/auth/me').json()['user']['display_name'] == 'Updated Admin'
    client.post('/auth/logout')
    assert client.post('/auth/login', json=original).status_code == 401
    assert client.post('/auth/login', json={'email': update['email'], 'password': update['new_password']}).status_code == 200
    assert client.put('/auth/account', json={'display_name': 'Name Only', 'email': update['email'], 'current_password': update['new_password']}).status_code == 200

def test_admin_profile_image_persists(tmp_path, monkeypatch):
    import base64
    client = auth_client(tmp_path, monkeypatch)
    account = {'display_name': 'Photo Admin', 'email': 'photo@example.com', 'password': 'a-secure-test-password'}
    assert client.put('/auth/profile-image', json={'image': ''}).status_code == 403
    client.post('/auth/setup', json=account)
    client.post('/auth/login', json=account)
    assert client.put('/auth/profile-image', json={'image': 'data:image/svg+xml;base64,invalid'}).status_code == 422
    assert client.put('/auth/profile-image', json={'image': 'data:image/jpeg;base64,invalid'}).status_code == 422
    image = 'data:image/jpeg;base64,' + base64.b64encode(b'\xff\xd8\xfftest\xff\xd9').decode()
    assert client.put('/auth/profile-image', json={'image': image}).status_code == 200
    assert client.get('/auth/me').json()['user']['profile_image'] == image
    assert client.get('/auth/users').json()[0]['profile_image'] == image
    client.post('/auth/logout')
    client.post('/auth/login', json=account)
    assert client.get('/auth/me').json()['user']['profile_image'] == image
    assert client.put('/auth/profile-image', json={'image': ''}).status_code == 200
    assert client.get('/auth/me').json()['user']['profile_image'] is None
    assert client.get('/auth/users').json()[0]['profile_image'] is None
