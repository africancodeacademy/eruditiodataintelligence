import importlib
import os
import sqlite3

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


def test_setup_requires_long_password(tmp_path, monkeypatch):
    client = auth_client(tmp_path, monkeypatch)
    response = client.post("/auth/setup", json={"display_name": "Test Admin", "email": "admin@example.com", "password": "shortpass"})
    assert response.status_code == 422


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
