"""Server-to-server Google Apps Script mail adapter. No credentials in URLs/logs."""
import hashlib
import hmac
import os
import re
import secrets
import time
from urllib.parse import urlsplit

import httpx

DAILY_LIMIT = 80
URL_PATTERN = re.compile(r"https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec")


def configured():
    # Partial configuration fails closed, instead of selecting another sender.
    return bool(os.getenv("GO_MAIL_RELAY_URL") or os.getenv("GO_MAIL_RELAY_SECRET"))


def send(email, code):
    url = os.getenv("GO_MAIL_RELAY_URL", "")
    key = os.getenv("GO_MAIL_RELAY_SECRET", "")
    if not URL_PATTERN.fullmatch(url) or len(key) < 32:
        raise RuntimeError("Email relay not configured")
    # Sign all fields, including a timestamp and unique nonce; never put the code
    # or secret in a URL. Apps Script will only accept a signature once.
    ts = int(time.time() * 1000)
    nonce = secrets.token_hex(16)
    message = f"v1\n{ts}\n{nonce}\n{email}\n{code}"
    sig = hmac.new(key.encode(), message.encode(), hashlib.sha256).hexdigest()
    payload = dict(ts=ts, nonce=nonce, email=email, code=code, sig=sig)
    try:
        response = httpx.post(url, json=payload, timeout=15, follow_redirects=False)
        # ContentService returns a one-time URL on Google's content host. Never
        # forward the signed POST to a redirect or an untrusted destination.
        if response.status_code in (301, 302, 303):
            target = response.headers.get("location", "")
            parsed = urlsplit(target)
            if parsed.scheme != "https" or parsed.netloc != "script.googleusercontent.com":
                raise RuntimeError("Email relay unavailable")
            response = httpx.get(target, timeout=15, follow_redirects=False)
        response.raise_for_status()
        result = response.json()
        if not isinstance(result, dict) or result.get("ok") is not True:
            raise RuntimeError("Email relay rejected request")
    except (httpx.HTTPError, ValueError):
        raise RuntimeError("Email relay unavailable") from None
