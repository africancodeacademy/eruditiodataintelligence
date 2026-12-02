"""Private Supabase Storage adapter for durable source workbook files."""
from __future__ import annotations

import os
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen


SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
BUCKET = os.getenv("SUPABASE_STORAGE_BUCKET", "private-imports").strip()
ENABLED = bool(SUPABASE_URL and SERVICE_ROLE_KEY)


def configuration_error() -> str | None:
    if bool(SUPABASE_URL) != bool(SERVICE_ROLE_KEY):
        return "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured together"
    if os.getenv("VERCEL", "").lower() in {"1", "true"} and not ENABLED:
        return "Supabase Storage credentials are required on Vercel"
    if ENABLED and not BUCKET:
        return "SUPABASE_STORAGE_BUCKET must not be empty"
    return None


def _request(method: str, object_key: str, payload: bytes | None = None) -> None:
    if not ENABLED:
        return
    encoded_key = "/".join(quote(part, safe="") for part in object_key.split("/"))
    url = f"{SUPABASE_URL}/storage/v1/object/{quote(BUCKET, safe='')}/{encoded_key}"
    headers = {"apikey": SERVICE_ROLE_KEY, "Authorization": f"Bearer {SERVICE_ROLE_KEY}"}
    if payload is not None:
        headers["Content-Type"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        headers["x-upsert"] = "false"
    request = Request(url, data=payload, headers=headers, method=method)
    try:
        with urlopen(request, timeout=30) as response:
            response.read()
    except HTTPError as exc:
        detail = exc.read(512).decode("utf-8", "replace")
        raise RuntimeError(f"Supabase Storage returned HTTP {exc.code}: {detail}") from exc
    except (TimeoutError, URLError) as exc:
        raise RuntimeError("Could not reach Supabase Storage") from exc


def upload(object_key: str, payload: bytes) -> None:
    _request("POST", object_key, payload)


def delete(object_key: str) -> None:
    _request("DELETE", object_key)
