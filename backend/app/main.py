"""FastAPI routes matching the published frontend's Api interface."""
from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager, suppress
import json
import hmac
import logging
import os
from pathlib import Path
import secrets
import time
from typing import Literal

from fastapi import FastAPI, Header, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from . import auth, games
from .bot import Bot, RANKS
from .games import now, ok, fail
from .storage import DB

log = logging.getLogger("go")
Color = Literal["black", "white"]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Handicap(Model):
    stones: Literal[2,3,4]
    to: Literal["me","opponent"]


class Settings(Model):
    size: Literal[9,13,19]
    color: Literal["black","white","random"]
    minutes: Literal[5,10,20] | None = None
    handicap: Handicap | None = None


class BotCreate(Model):
    settings: Settings
    level: str = Field(min_length=1,max_length=30)


class InviteCreate(Model):
    settings: Settings
    friendId: int | None = None


class Point(Model):
    x: int = Field(strict=True,ge=0,le=18)
    y: int = Field(strict=True,ge=0,le=18)


class Action(Model):
    kind: Literal["move","pass","resign","undo","pause","rematch","answer",
                  "answer-rematch","resume","toggle-dead","confirm-score","return-to-game"]
    point: Point | None = None
    accept: bool | None = None
    version: int | None = Field(default=None,ge=0)
    revision: int | None = Field(default=None,ge=0)
    actionId: str | None = Field(default=None,max_length=80)


class Credentials(Model):
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)


class Email(Model):
    email: str = Field(max_length=254)


class Code(Email):
    code: str = Field(pattern=r"^[0-9]{6}$")


class Name(Model):
    name: str = Field(max_length=32)


class Profile(Name):
    avatar: str = Field(max_length=20)


class Answer(Model):
    accept: bool


def extract_token(authorization):
    if not authorization or not authorization.startswith("Bearer "):
        return ""
    return authorization[7:]


def actor_for(tx, authorization):
    actor = auth.actor_for(tx, extract_token(authorization))
    if not actor:
        raise HTTPException(401, "Session expired")
    return actor


def account(tx, authorization):
    actor = actor_for(tx, authorization)
    row = auth.user_for(tx, actor)
    if not row:
        raise HTTPException(403, "Account required")
    return row


def invite_status(i):
    return "expired" if i["status"] == "pending" and i["expiresAt"] <= now() else i["status"]


def invite_view(tx, i, actor):
    if not i or (i["target"] and actor not in (i["creator"],i["target"])):
        return None
    status = invite_status(i)
    if status == "accepted" and actor not in (i["creator"],i["joined"]):
        status = "taken"
    return dict(id=i["id"], settings=i["settings"], komi=games.KOMI,
                **{"from":auth.public(auth.user_for(tx,i["creator"])),
                   "to":auth.public(auth.user_for(tx,i["target"])) if i["target"] else None},
                expiresAt=i["expiresAt"], status=status, isMine=i["creator"]==actor,
                gameId=i["gameId"] if status=="accepted" else None)


def owned_game(tx, gid, actor):
    g = tx.get("games", gid)
    return g if g and games.user_color(g, actor) else None


def load_game(tx,gid,actor):
    g = owned_game(tx,gid,actor)
    if not g:
        raise HTTPException(404,"Game not found")
    return g


def make_app(database_url=None):
    db = DB(database_url)

    bot = Bot()
    wake = None
    bot_task = None
    game_subscribers: dict[str, set[asyncio.Event]] = {}

    def notify_game(gid, exclude=None):
        for event in game_subscribers.get(gid, ()):
            if event is not exclude:
                event.set()

    def committed(game_ids):
        wake.set()
        for gid in game_ids:
            notify_game(gid)

    def scan(bot_busy):
        # No periodic DB polling when there are no scheduled tasks. This also helps free databases sleep.
        tasks = []
        deadlines = []
        stamp = now()
        with db.tx() as tx:
            for g in tx.values("games"):
                games.check_expiry(tx,g)
                if g["phase"] == "active":
                    if g["clock"] is not None:
                        deadlines.append(g["clockAt"]+g["clock"][g["toMove"]])
                    if not bot_busy and g["actors"][g["toMove"]] is None:
                        if games.bot_due(g,stamp):
                            tasks.append(g)
                        else:
                            deadlines.append(g["botDue"])
                if g["request"]:
                    deadlines.append(g["request"]["expires"])
        job = min(tasks,key=lambda g:g["botDue"]) if tasks else None
        delay = max(.01,(min(deadlines)-now())/1000) if deadlines else None
        return job,delay

    def commit_bot(snapshot,choice):
        with db.tx() as tx:
            g=tx.get("games",snapshot["id"])
            if not g:
                return
            games.check_expiry(tx,g)
            if g["version"] == snapshot["version"] and games.bot_due(g):
                games.apply_bot_choice(tx,g,choice)

    async def think(snapshot):
        try:
            # Slow external inference does not hold a database lock or block game timers.
            choice = await asyncio.to_thread(bot.choose,snapshot)
            await asyncio.to_thread(commit_bot,snapshot,choice)
        except Exception:
            log.exception("Bot turn failed")
            await asyncio.sleep(.5)
        finally:
            wake.set()

    async def background():
        nonlocal bot_task
        while True:
            wake.clear()
            try:
                job,delay = await asyncio.to_thread(scan, bool(bot_task and not bot_task.done()))
                if job:
                    bot_task=asyncio.create_task(think(job))
                if delay is None:
                    await wake.wait()
                else:
                    with suppress(asyncio.TimeoutError):
                        await asyncio.wait_for(wake.wait(),delay)
            except Exception:
                log.exception("Game processing failed")
                await asyncio.sleep(1)

    @asynccontextmanager
    async def lifespan(app):
        nonlocal wake, bot_task
        wake = asyncio.Event()
        bot_task = None
        db.init()
        loop = asyncio.get_running_loop()
        db.after_game_commit = lambda ids: loop.call_soon_threadsafe(committed, ids)
        task = asyncio.create_task(background())
        try:
            yield
        finally:
            db.after_game_commit = None
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
            if bot_task and not bot_task.done():
                await bot_task
            try:
                await asyncio.to_thread(bot.close)
            finally:
                await asyncio.to_thread(db.close)

    app = FastAPI(title="Гошка API",version="0.2.0",lifespan=lifespan)
    app.state.db = db
    app.state.bot = bot
    origins = os.getenv("CORS_ORIGINS","http://localhost:8000,http://127.0.0.1:8000,http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173,https://rusgilnai-web.github.io").split(",")
    render_url = os.getenv("RENDER_EXTERNAL_URL")
    origins = [origin.strip().rstrip("/") for origin in origins if origin.strip()]
    if render_url:
        origins.append(render_url.rstrip("/"))
    app.add_middleware(CORSMiddleware,allow_origins=origins,allow_methods=["GET","POST"],allow_headers=["Authorization","Content-Type"],allow_credentials=False)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        # Never echo credential/OTP input or exception context in an API response.
        if request.url.path.startswith("/api/session/"):
            return JSONResponse(status_code=422, content={"detail": "Invalid registration or session data"})
        from fastapi.exception_handlers import request_validation_exception_handler
        return await request_validation_exception_handler(request, exc)

    def client_ip(request):
        return request.client.host if request.client else "unknown"

    def require_otp_secret():
        try:
            auth.otp_secret()
        except RuntimeError:
            raise HTTPException(503,"Email delivery unavailable") from None

    def deliver_code(actor, email, challenge, code):
        # Network I/O is outside the database write lock. Until the provider
        # accepts the message the code is unusable, and a failed send is invalidated.
        delivered = False
        try:
            auth.send_code(email, code)
            delivered = True
        except Exception:
            # No traceback, provider response, email address or plaintext OTP in logs.
            log.warning("Registration email delivery failed")
        with db.tx() as tx:
            reg = tx.get("registrations", actor)
            if reg and reg.get("challenge") == challenge and reg.get("delivery") == "pending":
                reg["delivery"] = "sent" if delivered else "failed"
                if not delivered:
                    auth.clear_code(reg)
                tx.put("registrations", actor, reg)
            else:
                delivered = False
        if not delivered:
            raise HTTPException(503,"Email delivery unavailable")
        return ok()

    @app.get("/health")
    def health():
        # Liveness only: hosting health probes must not keep an idle database awake.
        return {"status":"ok","bot":bot.mode}

    @app.post("/api/session/guest")
    def guest():
        with db.tx() as tx:
            token,_ = auth.create_session(tx)
            return {"token":token,"user":None}

    @app.get("/api/session")
    def session(authorization: str | None = Header(None)):
        with db.tx(write=False) as tx:
            actor = actor_for(tx, authorization)
            return {"user":auth.public(auth.user_for(tx,actor))}

    @app.post("/api/session/login")
    def login(data: Credentials, request: Request, authorization: str | None = Header(None)):
        with db.tx() as tx:
            actor = actor_for(tx,authorization)
            ip = request.client.host if request.client else "unknown"
            if not auth.rate(tx,"login:"+ip,60,600000):
                return fail("wrong-credentials")
            row = tx.one("SELECT * FROM users WHERE email=?", (auth.email_key(data.email),))
            if not row or not auth.verify_password(data.password,row["password"]):
                return fail("wrong-credentials")
            auth.revoke(tx,extract_token(authorization))
            token,_ = auth.create_session(tx,row["actor"])
            return ok(token=token,user=auth.public(row))

    @app.post("/api/session/code")
    def request_code(data: Credentials, request: Request, authorization: str | None=Header(None)):
        email = auth.email_key(data.email)
        if not email or not 8 <= len(data.password) or len(data.password.encode()) > 72:
            raise HTTPException(422,"Invalid email or password")
        require_otp_secret()
        with db.tx() as tx:
            actor = actor_for(tx,authorization)
            if auth.user_for(tx,actor):
                raise HTTPException(409,"Already registered")
            if tx.one("SELECT id FROM users WHERE email=?", (email,)):
                return fail("email-taken")
            if not auth.reserve_delivery(tx,actor,email,client_ip(request)):
                raise HTTPException(429,"Wait before requesting another code")
            prior = tx.get("registrations",actor)
            reg = prior if prior and prior["email"] == email else {"email":email}
            reg["password"] = auth.password_hash(data.password)
            code = auth.make_code(reg)
            tx.put("registrations",actor,reg)
        return deliver_code(actor,email,reg["challenge"],code)

    @app.post("/api/session/resend")
    def resend(data: Email, request: Request, authorization: str | None=Header(None)):
        require_otp_secret()
        with db.tx() as tx:
            actor = actor_for(tx,authorization)
            reg = tx.get("registrations",actor)
            if not reg or reg["email"] != auth.email_key(data.email) or reg.get("confirmed"):
                raise HTTPException(404,"Registration not found")
            if not auth.reserve_delivery(tx,actor,reg["email"],client_ip(request)):
                raise HTTPException(429,"Wait before resending")
            code = auth.make_code(reg)
            tx.put("registrations",actor,reg)
        return deliver_code(actor,reg["email"],reg["challenge"],code)

    @app.post("/api/session/confirm")
    def confirm(data: Code, request: Request, authorization: str | None=Header(None)):
        require_otp_secret()
        with db.tx() as tx:
            actor = actor_for(tx,authorization)
            reg=tx.get("registrations",actor)
            if (not reg or reg["email"] != auth.email_key(data.email)
                    or reg.get("confirmed") or reg.get("delivery") != "sent"
                    or now() >= reg["expires"] or reg["attempts"] >= auth.CODE_ATTEMPTS
                    or not reg.get("codeHash") or not reg.get("salt")):
                return fail("expired-code")
            if not auth.reserve_attempt(tx,actor,reg["email"],client_ip(request)):
                return fail("expired-code")
            reg["attempts"] += 1
            if not hmac.compare_digest(auth.code_digest(reg["salt"],data.code),reg["codeHash"]):
                tx.put("registrations",actor,reg)
                return fail("wrong-code")
            # Consumed immediately. A separate, short-lived, actor-bound grant
            # lets the already-verified person pick a nickname (including retries).
            auth.clear_code(reg)
            reg["confirmed"] = True
            reg["confirmedUntil"] = now()+auth.CONFIRM_TTL
            tx.put("registrations",actor,reg)
            return ok()

    @app.post("/api/session/nickname")
    def nickname(data: Name, authorization: str | None=Header(None)):
        with db.tx() as tx:
            actor=actor_for(tx,authorization)
            reg=tx.get("registrations",actor)
            if not reg or not reg.get("confirmed") or now() >= reg.get("confirmedUntil", 0):
                raise HTTPException(403,"Confirm email first")
            key=auth.name_key(data.name)
            if not key:
                raise HTTPException(422,"Invalid name")
            if tx.one("SELECT id FROM users WHERE name_key=?", (key,)):
                return fail("name-taken")
            if tx.one("SELECT id FROM users WHERE email=?", (reg["email"],)):
                raise HTTPException(409,"Email already taken")
            public_id=10000+secrets.randbelow(90000)
            while tx.one("SELECT id FROM users WHERE id=?", (public_id,)):
                public_id=10000+secrets.randbelow(90000)
            tx.execute("INSERT INTO users(id,actor,email,name_key,name,avatar,password) VALUES (?,?,?,?,?,?,?)",
                       (public_id,actor,reg["email"],key,data.name.strip(),"default",reg["password"]))
            tx.execute("DELETE FROM registrations WHERE actor=?", (actor,))
            auth.revoke(tx,extract_token(authorization))
            token,_ = auth.create_session(tx,actor)
            return ok(token=token,user=auth.public(auth.user_for(tx,actor)))

    @app.post("/api/session/profile")
    def profile_update(data: Profile, authorization: str | None=Header(None)):
        with db.tx() as tx:
            user=account(tx,authorization)
            key=auth.name_key(data.name)
            if not key or data.avatar not in auth.AVATARS:
                raise HTTPException(422,"Invalid name or avatar")
            if tx.one("SELECT id FROM users WHERE name_key=? AND id<>?", (key,user["id"])):
                return fail("name-taken")
            tx.execute("UPDATE users SET name=?,name_key=?,avatar=? WHERE id=?",
                       (data.name.strip(),key,data.avatar,user["id"]))
            return ok(user=auth.public(auth.user_for(tx,user["actor"])))

    @app.post("/api/session/logout")
    def logout(authorization: str | None=Header(None)):
        with db.tx() as tx:
            actor_for(tx,authorization)
            auth.revoke(tx,extract_token(authorization))
            token,_=auth.create_session(tx)
            return {"token":token,"user":None}

    @app.get("/api/games")
    def get_games(authorization: str | None=Header(None)):
        with db.tx(write=False) as tx:
            actor=actor_for(tx,authorization)
            visible=[games.view(g,games.user_color(g,actor)) for g in tx.values("games") if games.user_color(g,actor)]
            return {"current":[g for g in visible if g["phase"]!="finished"],
                    "finished":[g for g in visible if g["phase"]=="finished"]}

    @app.post("/api/games/bot")
    def create_bot(data: BotCreate, authorization: str | None=Header(None)):
        with db.tx() as tx:
            actor=actor_for(tx,authorization)
            g=games.new_game(tx,data.settings.model_dump(),actor,level=data.level,bot_name=bot.label(data.level))
            return {"gameId":g["id"]}

    @app.get("/api/games/{gid}")
    def get_game(gid: str, authorization: str | None=Header(None)):
        with db.tx(write=False) as tx:
            actor=actor_for(tx,authorization)
            g=owned_game(tx,gid,actor)
            return games.view(g,games.user_color(g,actor)) if g else None

    @app.post("/api/games/{gid}/actions")
    def game_action(gid: str,data: Action,response: Response,authorization: str | None=Header(None)):
        started = time.perf_counter()
        with db.tx() as tx:
            actor=actor_for(tx,authorization)
            g=load_game(tx,gid,actor)
            before=g["moveNumber"]
            result=games.action(tx,g,actor,data.model_dump())
            if result["ok"] and g["moveNumber"]>before and g["phase"]=="active":
                opponent=auth.user_for(tx,g["actors"][g["toMove"]]) if g["actors"][g["toMove"]] else None
                if opponent:
                    auth.notify(tx,opponent["id"],"move",f"Ваш ход в партии с {g['players'][games.opposite(g['toMove'])]['name']}",link="/games/"+gid)
            # The caller doesn't need to wait for a separate WS message. Always
            # create the view for this authenticated player, never the opponent.
            if result["ok"]:
                result = {**result, "game": games.view(g, games.user_color(g, actor))}
        # Measure application/DB work separately from network and proxy latency.
        response.headers["Server-Timing"] = f"game;dur={(time.perf_counter()-started)*1000:.2f}"
        return result

    @app.get("/api/games/{gid}/requests/{rid}")
    def get_request(gid: str,rid: str,authorization: str | None=Header(None)):
        with db.tx(write=False) as tx:
            actor=actor_for(tx,authorization)
            g=load_game(tx,gid,actor)
            r=g["request"]
            if r and r["id"]==rid and r["actor"]==actor:
                return {"answer":"pending"}
            result=g["answers"].get(rid)
            if result and result["actor"]==actor:
                return {"answer":result["answer"],"gameId":result["gameId"]}
            return {"answer":"declined","gameId":None}

    @app.get("/api/games/{gid}/record")
    def record(gid: str,authorization: str | None=Header(None)):
        with db.tx(write=False) as tx:
            actor=actor_for(tx,authorization)
            g=owned_game(tx,gid,actor)
            if not g:
                return None
            return {"game":games.view(g,games.user_color(g,actor)),
                    "frames":[{k:p[k] for k in ("stones","lastMove","captures")} for p in g["history"]]}

    @app.post("/api/invites")
    def create_invite(data: InviteCreate,authorization: str | None=Header(None)):
        with db.tx() as tx:
            actor=actor_for(tx,authorization)
            target=None
            if data.friendId is not None:
                user=account(tx,authorization)
                other=tx.one("SELECT * FROM users WHERE id=?", (data.friendId,))
                a,b=sorted([user["id"],data.friendId])
                friendship=tx.one("SELECT status FROM friendships WHERE left_id=? AND right_id=?", (a,b))
                if not other or not friendship or friendship["status"]!="accepted":
                    raise HTTPException(403,"Friend required")
                target=other["actor"]
            i=dict(id=games.uid(),creator=actor,target=target,joined=None,
                   settings=data.settings.model_dump(),expiresAt=now()+180000,status="pending",gameId=None)
            tx.put("invites",i["id"],i)
            if target:
                auth.notify(tx,data.friendId,"invite",f"{user['name']} приглашает в партию",
                            avatar=user["avatar"],link="/invites/"+i["id"])
            return {"inviteId":i["id"]}

    @app.get("/api/invites/incoming")
    def incoming(authorization: str | None=Header(None)):
        with db.tx(write=False) as tx:
            actor=actor_for(tx,authorization)
            return next((invite_view(tx,i,actor) for i in tx.values("invites") if i["target"]==actor and invite_status(i)=="pending"),None)

    @app.get("/api/invites/{iid}")
    def get_invite(iid: str,authorization: str | None=Header(None)):
        with db.tx(write=False) as tx:
            return invite_view(tx,tx.get("invites",iid),actor_for(tx,authorization))

    @app.post("/api/invites/{iid}/join")
    def join_invite(iid: str,authorization: str | None=Header(None)):
        with db.tx() as tx:
            actor=actor_for(tx,authorization)
            i=tx.get("invites",iid)
            if not i or i["creator"]==actor or (i["target"] and i["target"]!=actor):
                return fail("unavailable")
            if i["status"]=="accepted":
                return ok(gameId=i["gameId"]) if i["joined"]==actor else fail("taken")
            if invite_status(i)!="pending":
                return fail("unavailable")
            # Invite consumption and creation of a game are one atomic transaction.
            g=games.new_game(tx,i["settings"],i["creator"],actor)
            i.update(status="accepted",gameId=g["id"],joined=actor)
            tx.put("invites",iid,i)
            return ok(gameId=g["id"])

    @app.post("/api/invites/{iid}/cancel")
    def cancel_invite(iid: str,authorization: str | None=Header(None)):
        with db.tx() as tx:
            actor=actor_for(tx,authorization)
            i=tx.get("invites",iid)
            if not i or i["creator"]!=actor:
                raise HTTPException(404,"Invite not found")
            if invite_status(i)=="pending":
                i["status"]="cancelled"
                tx.put("invites",iid,i)
            return ok()

    @app.get("/api/players/friends")
    def get_friends(authorization: str | None=Header(None)):
        with db.tx(write=False) as tx:
            user=account(tx,authorization)
            friends,requests=[],[]
            for r in tx.all("SELECT * FROM friendships WHERE left_id=? OR right_id=?",(user["id"],user["id"])):
                other=r["right_id"] if r["left_id"]==user["id"] else r["left_id"]
                person=auth.public(tx.one("SELECT * FROM users WHERE id=?",(other,)))
                if r["status"]=="accepted":
                    friends.append(person)
                elif r["sender"]!=user["id"]:
                    requests.append(person)
            return {"friends":friends,"requests":requests}

    @app.post("/api/players/{other}/request")
    def friend_request(other: int,authorization: str | None=Header(None)):
        with db.tx() as tx:
            user=account(tx,authorization)
            me=user["id"]
            if me==other:
                return fail("self")
            if not tx.one("SELECT id FROM users WHERE id=?",(other,)):
                return fail("not-found")
            a,b=sorted([me,other])
            r=tx.one("SELECT * FROM friendships WHERE left_id=? AND right_id=?",(a,b))
            if r:
                return fail("already-friend" if r["status"]=="accepted" else "already-sent" if r["sender"]==me else "incoming")
            tx.execute("INSERT INTO friendships(left_id,right_id,sender,status) VALUES (?,?,?,?)",(a,b,me,"pending"))
            auth.notify(tx,other,"friend-request",f"{user['name']} хочет дружить",avatar=user["avatar"],user_id=me)
            return ok()

    @app.post("/api/players/{other}/answer")
    def friend_answer(other: int,data: Answer,authorization: str | None=Header(None)):
        with db.tx() as tx:
            user=account(tx,authorization)
            me=user["id"]
            a,b=sorted([me,other])
            if data.accept:
                tx.execute("UPDATE friendships SET status='accepted' WHERE left_id=? AND right_id=? AND sender=? AND status='pending'",(a,b,other))
            else:
                tx.execute("DELETE FROM friendships WHERE left_id=? AND right_id=? AND sender=? AND status='pending'",(a,b,other))
            for n in tx.all("SELECT id,payload FROM notifications WHERE recipient=?",(me,)):
                info=json.loads(n["payload"])
                if info["kind"]=="friend-request" and info["userId"]==other:
                    info["userId"]=None
                    info["unread"]=False
                    tx.execute("UPDATE notifications SET payload=? WHERE id=?",(json.dumps(info,ensure_ascii=False),n["id"]))
            return ok()

    @app.get("/api/players/{other}")
    def player_profile(other: int,authorization: str | None=Header(None)):
        with db.tx(write=False) as tx:
            actor=actor_for(tx,authorization)
            user=auth.user_for(tx,actor)
            person=tx.one("SELECT * FROM users WHERE id=?",(other,))
            if not person:
                return None
            wins=losses=0
            for g in tx.values("games"):
                c=games.user_color(g,person["actor"])
                if c and g["result"]:
                    wins+=int(g["result"]["winner"]==c)
                    losses+=int(g["result"]["winner"]!=c)
            friend=False
            if user:
                a,b=sorted([user["id"],other])
                r=tx.one("SELECT status FROM friendships WHERE left_id=? AND right_id=?",(a,b))
                friend=bool(r and r["status"]=="accepted")
            return {**auth.public(person),"wins":wins,"losses":losses,"isFriend":friend}

    @app.get("/api/notifications")
    def get_notifications(authorization: str | None=Header(None)):
        with db.tx(write=False) as tx:
            user=auth.user_for(tx,actor_for(tx,authorization))
            if not user:
                return []
            rows=[json.loads(r["payload"]) for r in tx.all("SELECT payload FROM notifications WHERE recipient=?",(user["id"],))]
            return sorted(rows,key=lambda r:r["created"],reverse=True)[:100]

    @app.post("/api/notifications/{nid}/read")
    def notification_read(nid: str,authorization: str | None=Header(None)):
        with db.tx() as tx:
            user=account(tx,authorization)
            auth.mark_read(tx,user["id"],nid)
            return ok()

    presence: dict[tuple[str,str],int] = {}
    disconnected: dict[tuple[str,str],int] = {}

    def subscription_data(token,kind,key):
        with db.tx(write=False) as tx:
            actor=auth.actor_for(tx,token)
            if not actor:
                return None,None,None,None
            if kind=="games":
                g=owned_game(tx,key,actor)
                return actor,games.view(g,games.user_color(g,actor)) if g else None,g["version"] if g else None,g["actors"][games.opposite(games.user_color(g,actor))] if g else None
            i=invite_view(tx,tx.get("invites",key),actor)
            return actor,i,json.dumps(i,sort_keys=True),None

    async def socket_reader(ws):
        # Keep receiving independently of game updates, including close frames.
        while True:
            message = await ws.receive()
            if message["type"] == "websocket.disconnect":
                return

    @app.websocket("/ws/{kind}/{key}")
    async def socket(ws: WebSocket,kind: str,key: str):
        if ws.headers.get("origin") not in origins or kind not in ("games","invites"):
            await ws.close(code=1008)
            return
        await ws.accept()
        connection_key = None
        changed = asyncio.Event()
        reader = None
        try:
            # First message carries the session token, not a URL query that might be logged.
            first=await asyncio.wait_for(ws.receive_json(),timeout=5)
            token=first.get("token","") if isinstance(first,dict) else ""
            if not isinstance(token,str):
                token=""
            # Subscribe before the first DB read; an update during that read
            # leaves the event set and cannot be lost. Single Uvicorn worker.
            if kind=="games":
                game_subscribers.setdefault(key,set()).add(changed)
            reader=asyncio.create_task(socket_reader(ws))
            previous=object()
            last=0
            while True:
                changed.clear()
                actor,data,version,opponent=await asyncio.to_thread(subscription_data,token,kind,key)
                if not actor:
                    await ws.close(code=4401)
                    return
                if data and kind=="games" and connection_key is None:
                    connection_key=(key,actor)
                    presence[connection_key]=presence.get(connection_key,0)+1
                    disconnected.pop(connection_key,None)
                    notify_game(key, exclude=changed)
                if kind=="games" and data and opponent and data["phase"]=="active":
                    other=(key,opponent)
                    since=disconnected.get(other)
                    if since and now()-since>5000 and not presence.get(other):
                        data["connection"]="opponent-lost"
                    version=(version,data["connection"])
                if version!=previous or now()-last>=10000:
                    await ws.send_json(data)
                    previous,last=version,now()
                # Game changes wake the socket immediately; periodic refresh is
                # only a fallback/heartbeat and also revalidates the session.
                # Invites retain their existing polling and expiry behaviour.
                waiter=asyncio.create_task(changed.wait())
                try:
                    done,_=await asyncio.wait((reader,waiter),timeout=10 if kind=="games" else .4,
                        return_when=asyncio.FIRST_COMPLETED)
                    if reader in done:
                        reader.result()
                        return
                finally:
                    waiter.cancel()
                    with suppress(asyncio.CancelledError):
                        await waiter
        except (WebSocketDisconnect, asyncio.TimeoutError, ValueError):
            return
        finally:
            if reader is not None:
                reader.cancel()
                with suppress(asyncio.CancelledError, WebSocketDisconnect):
                    await reader
            if kind=="games":
                subscribers=game_subscribers.get(key)
                if subscribers is not None:
                    subscribers.discard(changed)
                    if not subscribers:
                        game_subscribers.pop(key,None)
            if connection_key is not None:
                count=presence.get(connection_key,1)-1
                if count:
                    presence[connection_key]=count
                else:
                    presence.pop(connection_key,None)
                    disconnected[connection_key]=now()
                    # Preserve the existing five-second disconnect grace period.
                    asyncio.get_running_loop().call_later(5.05,notify_game,key)

    # Bundled, built frontend for one-command local demonstration; optional in API-only deployments.
    demo_dir = Path(__file__).resolve().parent.parent / "demo"
    if (demo_dir / "index.html").is_file():
        app.mount("/assets", StaticFiles(directory=demo_dir/"assets"), name="demo-assets")

        @app.get("/{path:path}", include_in_schema=False)
        def demo(path: str):
            if path.startswith(("api/", "ws/")):
                raise HTTPException(404)
            return FileResponse(demo_dir/"index.html")

    return app


app = make_app()
