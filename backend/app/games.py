"""Game aggregate and lifecycle. All mutations run within a database transaction."""
from copy import deepcopy
from datetime import datetime, timezone
import random
import secrets
import time

from .engine import Board, simulate, VALUES
from .bot import Choice, heuristic

KOMI = 6.5
BOT_DELAY = 900


def now():
    return int(time.time() * 1000)


def uid():
    return secrets.token_urlsafe(18)


def opposite(color):
    return "black" if color == "white" else "white"


def ok(**values):
    return {"ok": True, **values}


def fail(error):
    return {"ok": False, "error": error}


def user_color(g, actor):
    return next((color for color, player in g["actors"].items() if player == actor), None)


def participant(tx, actor):
    user = tx.one("SELECT name,avatar FROM users WHERE actor=?", (actor,))
    return {"name": user["name"] if user else "Гость",
            "avatar": user["avatar"] if user else "default", "kind": "human"}


def creator_color(settings):
    handicap = settings["handicap"]
    if handicap:
        return "black" if handicap["to"] == "me" else "white"
    return random.choice(["black", "white"]) if settings["color"] == "random" else settings["color"]


def frame(g):
    return deepcopy({key: g[key] for key in ("stones", "toMove", "moveNumber", "lastMove", "captures", "passes")})


def new_game(tx, settings, creator, other=None, level=None, bot_name=None):
    color = creator_color(settings)
    actors = {color: creator, opposite(color): other}
    players = {color: participant(tx, creator), opposite(color):
               participant(tx, other) if other else {"name": bot_name or f"Бот · {level}", "kind": "bot"}}
    return create(tx, settings["size"], actors, players, settings["minutes"],
                  settings["handicap"]["stones"] if settings["handicap"] else 0, level)


def create(tx, size, actors, players, minutes, handicap, level=None):
    board = Board(size)
    board.set_handicap(handicap)
    g = dict(id=uid(), size=size, actors=actors, players=players, stones=board.to_wire(),
             toMove="white" if handicap else "black", moveNumber=1, lastMove=None,
             captures={"black": 0, "white": 0}, komi=KOMI, minutes=minutes,
             clock={"black": minutes * 60000, "white": minutes * 60000} if minutes else None,
             clockAt=now(), phase="active", passes=0, scoring=None, result=None,
             version=0, history=[], request=None, answers={}, dedup={}, rematchId=None,
             level=level, botDue=now()+BOT_DELAY, updated=now(), scoringRevision=0)
    g["history"].append(frame(g))
    tx.save_game(g, "created", "system")
    return g


def clock_now(g, stamp=None):
    clock = deepcopy(g["clock"])
    if clock is not None and g["phase"] == "active":
        color = g["toMove"]
        clock[color] = max(0, clock[color] - max(0, (now() if stamp is None else stamp) - g["clockAt"]))
    return clock


def settle(g, stamp=None):
    stamp = now() if stamp is None else stamp
    g["clock"] = clock_now(g, stamp)
    g["clockAt"] = stamp


def finish(g, winner, reason, margin=None):
    g["phase"] = "finished"
    g["result"] = {"winner": winner, "reason": reason, "margin": margin,
                   "date": datetime.now(timezone.utc).strftime("%d.%m.%Y"),
                   "rematchOffered": False}
    if reason != "score":
        g["scoring"] = None
    if g["request"]:
        resolve(g, "declined")


def resolve(g, answer, game_id=None):
    r = g["request"]
    if not r:
        return
    g["answers"][r["id"]] = dict(answer=answer, gameId=game_id, actor=r["actor"])
    if len(g["answers"]) > 100:
        g["answers"].pop(next(iter(g["answers"])))
    g["request"] = None


def can_undo(g, color):
    return g["phase"] == "active" and any(p["toMove"] == color for p in g["history"][:-1])


def advance(g, point):
    if g["request"] and g["request"]["kind"] == "undo":
        resolve(g, "declined")
    g["toMove"] = opposite(g["toMove"])
    g["moveNumber"] += 1
    g["lastMove"] = point
    g["updated"] = now()
    g["botDue"] = now() + BOT_DELAY
    g["history"].append(frame(g))


def move(g, x, y):
    stones, captures, error = simulate(g["stones"], g["size"], x, y, g["toMove"],
                                      [p["stones"] for p in g["history"]])
    if error:
        return fail(error)
    settle(g)
    g["stones"] = stones
    g["captures"][g["toMove"]] += captures
    g["passes"] = 0
    advance(g, {"x": x, "y": y})
    return ok()


def refresh_score(g, dead, changed_by=None):
    g["scoringRevision"] += 1
    g["scoring"] = {"dead": sorted(dead),
                    **Board.from_wire(g["size"], g["stones"]).score(dead, g["komi"]),
                    "confirmed": [], "changedBy": changed_by, "revision": g["scoringRevision"]}


def pass_turn(g):
    settle(g)
    g["passes"] += 1
    advance(g, None)
    if g["passes"] >= 2:
        if g["request"]:
            resolve(g, "declined")
        g["phase"] = "scoring"
        refresh_score(g, [])
    return ok()


def undo(g, color):
    if not can_undo(g, color):
        return False
    # Undo the requester's last turn and any subsequent reply.
    target = max(i for i, p in enumerate(g["history"][:-1]) if p["toMove"] == color)
    g["history"] = g["history"][:target + 1]
    g.update(deepcopy(g["history"][-1]))
    # No time refund: the elapsed time is real.
    g["scoring"] = None
    g["botDue"] = now() + BOT_DELAY
    return True


def rematch(tx, g):
    if g["rematchId"]:
        return g["rematchId"]
    new = create(tx, g["size"], {c: g["actors"][opposite(c)] for c in ("black", "white")},
                 {c: g["players"][opposite(c)] for c in ("black", "white")},
                 g["minutes"], 0, g["level"])
    g["rematchId"] = new["id"]
    return new["id"]


def expire(g):
    stamp = now()
    if g["phase"] == "active" and g["clock"] is not None and clock_now(g, stamp)[g["toMove"]] == 0:
        settle(g, stamp)
        finish(g, opposite(g["toMove"]), "timeout")
        return "timeout"
    if g["request"] and stamp >= g["request"]["expires"]:
        resolve(g, "declined")
        return "request_expired"
    return None


def check_expiry(tx, g):
    event = expire(g)
    if event:
        tx.save_game(g, event, "system")


def view(g, color):
    """Same shared position, different myColor and private flags per participant."""
    if color is None:
        return None
    request = g["request"]
    incoming = request and request["from"] != color
    scoring = None
    if g["scoring"]:
        s = g["scoring"]
        scoring = {k: deepcopy(s[k]) for k in ("dead", "territory", "score", "revision")}
        scoring.update(myConfirmed=color in s["confirmed"],
                       opponent="changed" if s["changedBy"] == opposite(color) else "waiting")
    result = deepcopy(g["result"])
    if result:
        result["rematchOffered"] = bool(incoming and request["kind"] == "rematch")
    fields = ("id", "size", "stones", "players", "toMove", "moveNumber", "lastMove", "captures",
              "komi", "minutes", "phase", "version")
    stamp = now()
    return {**{k: deepcopy(g[k]) for k in fields}, "myColor": color,
            "clock": clock_now(g, stamp), "clockAt": stamp, "scoring": scoring, "result": result,
            "canUndo": can_undo(g, color) and not request,
            "opponentPassed": g["passes"] == 1 and g["toMove"] == color,
            "incoming": request["kind"] if incoming and request["kind"] != "rematch" else None,
            "connection": "online", "lastMoveAgo": "Только что" if stamp-g["updated"] < 60000 else "Ранее"}


def action(tx, g, actor, data):
    color = user_color(g, actor)
    if not color:
        return fail("forbidden")
    check_expiry(tx, g)
    key = f"{actor}:{data['actionId']}" if data.get("actionId") else None
    if key and key in g["dedup"]:
        return g["dedup"][key]
    kind = data["kind"]
    phase = g["phase"]
    bot = g["actors"][opposite(color)] is None
    # Server validates authority, turn and phase before any mutation.
    if kind in ("move", "pass"):
        if phase != "active" or g["toMove"] != color:
            return fail("not-your-turn")
        if data.get("version") is not None and data["version"] != g["version"]:
            return fail("not-your-turn")
        if kind == "move":
            point = data.get("point")
            if point is None:
                return fail("occupied")
            result = move(g, point["x"], point["y"])
        else:
            result = pass_turn(g)
    elif kind == "resign":
        if phase == "finished":
            return fail("game_finished")
        settle(g)
        finish(g, opposite(color), "resign")
        result = ok()
    elif kind in ("undo", "pause", "rematch"):
        if g["request"]:
            return fail("request_pending")
        if kind == "rematch":
            if phase != "finished":
                return fail("wrong_phase")
            if g["rematchId"]:
                return ok(answer="accepted", gameId=g["rematchId"])
        elif phase != "active" or (kind == "undo" and not can_undo(g, color)):
            return ok(answer="declined")
        if bot:
            if kind == "undo":
                settle(g)
                undo(g, color)
            elif kind == "pause":
                settle(g)
                g["phase"] = "paused"
            else:
                result = ok(answer="accepted", gameId=rematch(tx, g))
            if kind != "rematch":
                result = ok(answer="accepted")
        else:
            request = dict(id=uid(), kind=kind, actor=actor, expires=now()+45000)
            request["from"] = color
            g["request"] = request
            result = ok(requestId=request["id"])
    elif kind in ("answer", "answer-rematch"):
        r = g["request"]
        if not r or r["from"] == color or (r["kind"] == "rematch") != (kind == "answer-rematch"):
            return fail("no_request")
        accepted = bool(data.get("accept"))
        if accepted and r["kind"] == "undo":
            settle(g)
            accepted = undo(g, r["from"])
        if accepted and r["kind"] == "pause":
            settle(g)
            g["phase"] = "paused"
        next_id = rematch(tx, g) if accepted and r["kind"] == "rematch" else None
        resolve(g, "accepted" if accepted else "declined", next_id)
        result = ok(gameId=next_id)
    elif kind == "resume":
        if phase != "paused":
            return fail("wrong_phase")
        settle(g)
        g["phase"] = "active"
        g["botDue"] = now() + BOT_DELAY
        result = ok()
    elif kind in ("toggle-dead", "confirm-score", "return-to-game"):
        if phase != "scoring":
            return fail("wrong_phase")
        s = g["scoring"]
        if kind != "return-to-game" and data.get("revision") != s["revision"]:
            return fail("score_changed")
        if kind == "return-to-game":
            g["passes"] = 0
            g["history"][-1]["passes"] = 0
            g["scoring"] = None
            g["phase"] = "active"
            g["clockAt"] = now()
            g["botDue"] = now() + BOT_DELAY
        elif kind == "toggle-dead":
            if color in s["confirmed"]:
                return fail("already_confirmed")
            point = data.get("point")
            if not point:
                return fail("occupied")
            x, y = point["x"], point["y"]
            board = Board.from_wire(g["size"], g["stones"])
            if board.get_stone(x, y) not in VALUES.values():
                return ok()
            group = {b*g["size"]+a for a,b in board.get_group(x,y)}
            dead = set(s["dead"])
            refresh_score(g, dead-group if group <= dead else dead|group, color)
        else:
            if color not in s["confirmed"]:
                s["confirmed"].append(color)
            if bot or len(s["confirmed"]) == 2:
                margin = s["score"]["black"]["total"] - s["score"]["white"]["total"]
                finish(g, "black" if margin > 0 else "white", "score", abs(margin))
        result = ok()
    else:
        return fail("unknown_action")
    if result["ok"]:
        if key:
            g["dedup"][key] = result
            if len(g["dedup"]) > 256:
                g["dedup"].pop(next(iter(g["dedup"])))
        tx.save_game(g, kind, actor)
    return result


def bot_due(g, stamp=None):
    return (g["phase"] == "active" and g["actors"][g["toMove"]] is None
            and (now() if stamp is None else stamp) >= g["botDue"])


def apply_bot_choice(tx, g, choice: Choice):
    """Called only after reloading the same version under a database transaction."""
    if not bot_due(g):
        return
    g["players"][g["toMove"]]["name"] = choice.label
    if choice.kind == "resign":
        settle(g)
        finish(g, opposite(g["toMove"]), "resign")
        tx.save_game(g, "bot_resign", "bot")
        return
    if choice.kind == "move" and choice.point is not None:
        if move(g, *choice.point)["ok"]:
            tx.save_game(g, "bot_move", "bot")
            return
        # The Go rules engine has final authority, regardless of the external engine.
        choice = heuristic(g)
        g["players"][g["toMove"]]["name"] = choice.label
        if choice.kind == "move" and choice.point is not None and move(g, *choice.point)["ok"]:
            tx.save_game(g, "bot_fallback_move", "bot")
            return
    pass_turn(g)
    tx.save_game(g, "bot_pass", "bot")
