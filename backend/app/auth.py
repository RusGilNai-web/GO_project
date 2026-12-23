"""Opaque sessions, scrypt password hashes and email-code registration."""
import hashlib
import hmac
import json
import os
import re
import secrets
import smtplib
import unicodedata
from email.message import EmailMessage

import httpx

from .games import now, uid, ok, fail

DAY = 86400000
AVATARS = {"default","koi","crane","bamboo","fuji","teapot","fan","stones","persimmon","pine"}


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def password_hash(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1)
    return salt.hex() + ":" + digest.hex()


def verify_password(password, stored):
    salt, digest = stored.split(":")
    actual = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1)
    return hmac.compare_digest(actual.hex(), digest)


def create_session(tx, actor=None):
    token = secrets.token_urlsafe(32)
    actor = actor or uid()
    tx.execute("INSERT INTO sessions(token_hash,actor,expires) VALUES (?,?,?)",
               (token_hash(token), actor, now()+30*DAY))
    return token, actor


def actor_for(tx, token):
    if not token or len(token) > 200:
        return None
    row = tx.one("SELECT actor,expires FROM sessions WHERE token_hash=?", (token_hash(token),))
    return row["actor"] if row and row["expires"] > now() else None


def revoke(tx, token):
    tx.execute("DELETE FROM sessions WHERE token_hash=?", (token_hash(token),))


def public(row):
    return {k: row[k] for k in ("id", "name", "avatar")} if row else None


def user_for(tx, actor):
    return tx.one("SELECT * FROM users WHERE actor=?", (actor,))


def email_key(email):
    email = email.strip().lower()
    if len(email) > 254 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        return None
    return email


def name_key(name):
    name = name.strip()
    if not 3 <= len(name) <= 24 or any(not (unicodedata.category(c)[0] in "LN" or c in " _-") for c in name):
        return None
    return name.casefold()


def rate(tx, key, limit, period):
    row = tx.one("SELECT * FROM login_limits WHERE key=?", (key,))
    if row and row["expires"] > now():
        if row["attempts"] >= limit:
            return False
        tx.execute("UPDATE login_limits SET attempts=attempts+1 WHERE key=?", (key,))
    else:
        tx.execute("INSERT INTO login_limits(key,attempts,expires) VALUES (?,?,?) "
                   "ON CONFLICT(key) DO UPDATE SET attempts=excluded.attempts,expires=excluded.expires",
                   (key, 1, now()+period))
    return True


def send_code(email, code):
    subject = "Гошка — код регистрации"
    content = f"Ваш код регистрации: {code}. Действует 10 минут."
    key = os.getenv("BREVO_API_KEY")
    if key:
        sender = os.getenv("BREVO_FROM")
        if not sender:
            raise RuntimeError("BREVO_FROM needs a verified sender")
        try:
            response = httpx.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={"api-key":key},
                json={"sender":{"email":sender,"name":"Гошка"},
                      "to":[{"email":email}], "subject":subject, "textContent":content},
                timeout=10,
            )
            response.raise_for_status()
        except httpx.HTTPError:
            raise RuntimeError("Email API unavailable") from None
        return
    host = os.getenv("SMTP_HOST")
    if not host:
        if os.getenv("GO_DEV_MAIL") == "1":
            print(f"[LOCAL DEV ONLY] Registration code for {email}: {code}", flush=True)
            return
        raise RuntimeError("Email delivery is not configured")
    msg = EmailMessage()
    msg["From"] = os.environ["SMTP_FROM"]
    msg["To"] = email
    msg["Subject"] = subject
    msg.set_content(content)
    port = int(os.getenv("SMTP_PORT", "587"))
    cls = smtplib.SMTP_SSL if port == 465 else smtplib.SMTP
    with cls(host, port, timeout=10) as smtp:
        if port != 465:
            smtp.starttls()
        if os.getenv("SMTP_USER"):
            smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(msg)


def make_code(reg):
    code = f"{secrets.randbelow(1000000):06d}"
    salt = secrets.token_hex(16)
    reg.update(codeHash=token_hash(salt+code), salt=salt, expires=now()+600000,
               sent=now(), attempts=0, confirmed=False)
    return code


def notify(tx, recipient, kind, title, *, avatar=None, link=None, user_id=None):
    if recipient is None:
        return
    nid = uid()
    payload = dict(id=nid, kind=kind, title=title, time="Только что", unread=True,
                   avatar=avatar, link=link, userId=user_id, created=now())
    tx.execute("INSERT INTO notifications(id,recipient,payload) VALUES (?,?,?)",
               (nid, recipient, json.dumps(payload, ensure_ascii=False)))


def mark_read(tx, recipient, nid):
    row = tx.one("SELECT payload FROM notifications WHERE id=? AND recipient=?", (nid, recipient))
    if row:
        payload = json.loads(row["payload"])
        payload["unread"] = False
        tx.execute("UPDATE notifications SET payload=? WHERE id=?", (json.dumps(payload, ensure_ascii=False), nid))
