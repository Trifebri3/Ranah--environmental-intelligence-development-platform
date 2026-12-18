"""
Layanan autentikasi RANAH (Google Sign-In + sesi token + kontrol kuota Mode Publik).
- Kalau GOOGLE_CLIENT_ID diisi di .env, token Google ID diverifikasi langsung ke Google OAuth2 tokeninfo.
- Kalau belum diisi, tersedia mode Google Sign-In lokal/demo biar tetap bisa langsung diuji saat presentasi.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from typing import Any

import httpx

from app.config import settings


def create_session_token(payload: dict[str, Any], ttl_seconds: int = 60 * 60 * 24 * 7) -> str:
    """Bikin token sesi ringkas bertanda tangan HMAC-SHA256 (berlaku 7 hari)."""
    body = dict(payload)
    body["exp"] = int(time.time()) + ttl_seconds
    raw = json.dumps(body, separators=(",", ":"), sort_keys=True).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(settings.secret_key.encode("utf-8"), b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{b64}.{sig}"


def verify_session_token(token: str | None) -> dict[str, Any] | None:
    """Verifikasi tanda tangan & masa berlaku token sesi."""
    if not token or "." not in token:
        return None
    try:
        b64, sig = token.split(".", 1)
        expected = hmac.new(settings.secret_key.encode("utf-8"), b64.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        padded = b64 + "=" * (-len(b64) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        if int(data.get("exp", 0)) < int(time.time()):
            return None
        return data
    except Exception:
        return None


def verify_google_id_token(id_token: str) -> dict[str, Any]:
    """Verifikasi Google ID Token asli lewat endpoint resmi Google tokeninfo."""
    with httpx.Client(timeout=10.0) as client:
        resp = client.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": id_token})
    if resp.status_code != 200:
        raise ValueError("Token Google tidak valid atau sudah kedaluwarsa.")
    info = resp.json()
    aud = str(info.get("aud", ""))
    if settings.google_client_id and aud != settings.google_client_id:
        raise ValueError("Google Client ID tidak cocok dengan konfigurasi server.")
    email = str(info.get("email", "")).strip().lower()
    if not email:
        raise ValueError("Akun Google tidak menyertakan alamat email.")
    return {
        "email": email,
        "name": str(info.get("name") or email.split("@")[0]),
        "picture": str(info.get("picture") or ""),
        "provider": "google",
    }
