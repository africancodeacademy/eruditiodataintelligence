"""Private Supabase Storage adapter for durable source workbook files."""
from __future__ import annotations

import json
import os
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, quote, urlsplit, urlunsplit
from urllib.request import Request, urlopen


SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
BUCKET = os.getenv("SUPABASE_STORAGE_BUCKET", "private-imports").strip()
ENABLED = bool(SUPABASE_URL and SERVICE_ROLE_KEY)


def _auth_headers() -> dict[str, str]:
    headers = {"apikey": SERVICE_ROLE_KEY}
    if not SERVICE_ROLE_KEY.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {SERVICE_ROLE_KEY}"
    return headers


def configuration_error() -> str | None:
    if bool(SUPABASE_URL) != bool(SERVICE_ROLE_KEY):
        return "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured together"
    if os.getenv("VERCEL", "").lower() in {"1", "true"} and not ENABLED:
        return "Supabase Storage credentials are required on Vercel"
    if ENABLED and not BUCKET:
        return "SUPABASE_STORAGE_BUCKET must not be empty"
    return None


def _object_url(object_key: str) -> str:
    encoded_key = "/".join(quote(part, safe="") for part in object_key.split("/"))
    return f"{SUPABASE_URL}/storage/v1/object/{quote(BUCKET, safe='')}/{encoded_key}"


def _request(method: str, object_key: str, payload: bytes | None = None) -> bytes:
    if not ENABLED:
        return b""
    url = _object_url(object_key)
    headers = _auth_headers()
    if payload is not None:
        headers["Content-Type"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        headers["x-upsert"] = "false"
    request = Request(url, data=payload, headers=headers, method=method)
    try:
        with urlopen(request, timeout=90 if method == "GET" else 30) as response:
            return response.read()
    except HTTPError as exc:
        detail = exc.read(512).decode("utf-8", "replace")
        if method == "DELETE":
            if exc.code == 404:
                return b""
            try:
                payload = json.loads(detail)
            except json.JSONDecodeError:
                payload = None
            if (
                isinstance(payload, dict)
                and str(payload.get("statusCode")) == "404"
                and payload.get("error") == "not_found"
                and payload.get("code") == "NoSuchKey"
            ):
                return b""
        raise RuntimeError(f"Supabase Storage returned HTTP {exc.code}: {detail}") from exc
    except (TimeoutError, URLError) as exc:
        raise RuntimeError("Could not reach Supabase Storage") from exc


def upload(object_key: str, payload: bytes) -> None:
    _request("POST", object_key, payload)


def download(object_key: str) -> bytes:
    return _request("GET", object_key)


def delete(object_key: str) -> None:
    _request("DELETE", object_key)


def create_signed_upload_url(object_key: str) -> str:
    if not ENABLED:
        raise RuntimeError("Supabase Storage is not configured")
    encoded_key = "/".join(quote(part, safe="") for part in object_key.split("/"))
    url = f"{SUPABASE_URL}/storage/v1/object/upload/sign/{quote(BUCKET, safe='')}/{encoded_key}"
    headers = {**_auth_headers(), "Content-Type": "application/json"}
    request = Request(url, data=b"{}", headers=headers, method="POST")
    try:
        with urlopen(request, timeout=30) as response:
            result = json.loads(response.read())
    except HTTPError as exc:
        detail = exc.read(512).decode("utf-8", "replace")
        raise RuntimeError(f"Supabase Storage returned HTTP {exc.code}: {detail}") from exc
    except (TimeoutError, URLError) as exc:
        raise RuntimeError("Could not reach Supabase Storage") from exc
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise RuntimeError("Supabase Storage returned an invalid signed-upload response") from exc
    token = None
    # Match the Supabase SDK: the signed URL's token query parameter is authoritative.
    if isinstance(result, dict) and isinstance(result.get("url"), str):
        try:
            token = parse_qs(urlsplit(result["url"]).query).get("token", [None])[0]
        except ValueError as exc:
            raise RuntimeError("Supabase Storage returned an invalid signed-upload URL") from exc
    if not token and isinstance(result, dict):
        token = result.get("token")
    if (
        not isinstance(token, str)
        or len(token.split(".")) != 3
        or any(not part for part in token.split("."))
    ):
        raise RuntimeError("Supabase Storage did not return a valid signed-upload token")
    return token


def resumable_upload_endpoint() -> str:
    parsed = urlsplit(SUPABASE_URL)
    hostname = parsed.hostname
    if hostname and hostname.endswith(".supabase.co") and not hostname.endswith(".storage.supabase.co"):
        hostname = hostname.removesuffix(".supabase.co") + ".storage.supabase.co"
    if not hostname:
        raise RuntimeError("SUPABASE_URL must include a valid host")
    netloc = hostname
    if parsed.port:
        netloc = f"{hostname}:{parsed.port}"
    # x-signature tokens use the signed route; the ordinary route requires a user JWT.
    return urlunsplit((parsed.scheme, netloc, "/storage/v1/upload/resumable/sign", "", ""))


def browser_upload_origin() -> str:
    parsed = urlsplit(resumable_upload_endpoint())
    return urlunsplit((parsed.scheme, parsed.netloc, "", "", ""))
