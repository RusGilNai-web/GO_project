"""Opaque sessions, scrypt password hashes and email-code registration."""
import hashlib
import hmac
import json
import os
import re
import secrets
import smtplib
import ssl
import unicodedata
from email.message import EmailMessage

import httpx

from .games import now, uid, ok, fail
from . import mail_relay

DAY = 86400000
HOUR = 3600000
CODE_TTL = 600000
RESEND_DELAY = 60000
CODE_ATTEMPTS = 5
CONFIRM_TTL = 600000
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
    if mail_relay.configured():
        return mail_relay.send(email, code)
    subject = "Гошка — код регистрации"
    content = (f"Ваш код регистрации: {code}. Действует 10 минут.\n"
               "Если вы не регистрировались в Гошке, проигнорируйте это письмо.")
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
        raise RuntimeError("Email delivery is not configured")
    msg = EmailMessage()
    msg["From"] = os.environ["SMTP_FROM"]
    msg["To"] = email
    msg["Subject"] = subject
    msg.set_content(content)
    port = int(os.getenv("SMTP_PORT", "587"))
    context = ssl.create_default_context()
    transport = (smtplib.SMTP_SSL(host, port, timeout=10, context=context)
                 if port == 465 else smtplib.SMTP(host, port, timeout=10))
    with transport as smtp:
        if port != 465:
            smtp.starttls(context=context)
        if os.getenv("SMTP_USER"):
            smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(msg)


def otp_secret():
    key = os.getenv("GO_OTP_SECRET", "").encode()
    if len(key) < 32:
        raise RuntimeError("Email verification secret is not configured")
    return key


def code_digest(salt, code):
    # Six digits alone are easy to brute-force offline; a server-only key
    # prevents recovering the code from a stolen registration row.
    return hmac.new(otp_secret(), f"{salt}:{code}".encode(), hashlib.sha256).hexdigest()


def make_code(reg):
    previous_salt, previous_hash = reg.get("salt"), reg.get("codeHash")
    code = f"{secrets.randbelow(1000000):06d}"
    while previous_salt and previous_hash and hmac.compare_digest(code_digest(previous_salt, code), previous_hash):
        code = f"{secrets.randbelow(1000000):06d}"
    salt = secrets.token_hex(16)
    t = now()
    reg.update(challenge=secrets.token_urlsafe(16), codeHash=code_digest(salt, code),
               salt=salt, expires=t+CODE_TTL, sent=t, attempts=0,
               confirmed=False, delivery="pending")
    reg.pop("confirmedUntil", None)
    return code


def clear_code(reg):
    reg.pop("codeHash", None)
    reg.pop("salt", None)


def reserve_delivery(tx, actor, email, ip):
    # Same buckets for initial and repeat requests, including new guest sessions.
    # The caller rolls back this reservation if any earlier bucket is exhausted.
    t = now()
    return all(rate(tx, key, limit, period) for key, limit, period in (
        ("mail-cooldown-email:"+email, 1, RESEND_DELAY),
        ("mail-cooldown-actor:"+actor, 1, RESEND_DELAY),
        ("code:"+email, 5, HOUR),
        ("mail-actor:"+actor, 5, HOUR),
        ("code-ip:"+ip, 30, HOUR),
        ("mail-day:"+str(t//DAY), mail_relay.DAILY_LIMIT if mail_relay.configured() else 250, DAY-t%DAY),
    ))


def reserve_attempt(tx, actor, email, ip):
    # A resend or a fresh guest session cannot reset the hourly email limit.
    return all(rate(tx, key, limit, HOUR) for key, limit in (
        ("confirm-actor:"+actor, 10), ("confirm-email:"+email, 10),
        ("confirm-ip:"+ip, 60),
    ))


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
