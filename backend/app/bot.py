"""Go Text Protocol (GTP) bridge to independent Go engines.

Only the selected move crosses into Game; the server remains the rules authority.
"""
from __future__ import annotations

from dataclasses import dataclass
import logging
import os
from pathlib import Path
import queue
import random
import re
import shutil
import subprocess
import threading
import time

from .engine import Board, simulate

log = logging.getLogger("go.bot")
RANKS = ("20 кю","17 кю","14 кю","11 кю","8 кю","5 кю","2 кю",
         "1 дан","2 дан","3 дан","4 дан","5 дан")
# GNU Go's 1..10 search levels are not human kyu/dan ratings.
GNU_LEVELS = (1,1,2,2,3,4,5,6,7,8,9,10)
COLUMNS = "ABCDEFGHJKLMNOPQRST"


class GTPError(RuntimeError):
    pass


def vertex(size: int, x: int, y: int) -> str:
    if not (0 <= x < size and 0 <= y < size):
        raise GTPError("Position out of range")
    return f"{COLUMNS[x]}{size-y}"


def parse_vertex(size: int, answer: str):
    value = answer.strip().upper()
    if value in ("PASS", "RESIGN"):
        return value.lower(), None
    match = re.fullmatch(r"([A-HJ-T])([1-9][0-9]?)", value)
    if not match:
        raise GTPError("Malformed GTP vertex")
    x, y = COLUMNS.index(match[1]), size-int(match[2])
    if not (0 <= x < size and 0 <= y < size):
        raise GTPError("Engine returned out-of-bounds point")
    return "move", (x,y)


def katago_stones(size, board_text):
    """KataGo showboard includes move numbers (e.g. X1); ignore them."""
    found = {"black":set(), "white":set()}
    rows = set()
    for line in board_text.splitlines():
        match = re.fullmatch(r"\s*(\d+)\s+([.XO0-9 ]+)", line)
        if not match:
            continue
        row = int(match[1])
        cells = re.findall(r"[.XO]", match[2])
        if row not in range(1,size+1) or len(cells)!=size or row in rows:
            raise GTPError("Malformed KataGo board")
        rows.add(row)
        for x,cell in enumerate(cells):
            if cell in "XO":
                found["black" if cell=="X" else "white"].add(vertex(size,x,size-row))
    if len(rows)!=size:
        raise GTPError("Incomplete KataGo board")
    return found


def strength_index(level):
    if level not in RANKS:
        return 0
    return RANKS.index(level)


def human_profile(level):
    amount, rank = RANKS[strength_index(level)].split()
    return f"rank_{amount}{'k' if rank=='кю' else 'd'}"


class GTPProcess:
    """One bounded, persistent child process, reused across games."""
    def __init__(self, argv):
        self.argv = argv
        self.proc = None
        self.lines = None
        self.counter = 0

    def start(self):
        if self.proc and self.proc.poll() is None:
            return
        self.close()
        self.proc = subprocess.Popen(self.argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     stderr=subprocess.DEVNULL, text=True, encoding="utf-8",
                                     errors="replace", bufsize=1)
        lines = queue.Queue()
        self.lines = lines
        stream = self.proc.stdout

        def read():
            try:
                for line in stream:
                    lines.put(line)
            finally:
                lines.put(None)

        threading.Thread(target=read, daemon=True, name="gtp-reader").start()

    def close(self):
        p, self.proc = self.proc, None
        if not p:
            return
        try:
            if p.poll() is None:
                p.terminate()
                try:
                    p.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    p.kill()
                    p.wait(timeout=2)
        finally:
            if p.stdin:
                p.stdin.close()
            if p.stdout:
                p.stdout.close()

    def command(self, command, deadline):
        self.start()
        self.counter += 1
        ident = self.counter
        try:
            self.proc.stdin.write(f"{ident} {command}\n")
            self.proc.stdin.flush()
            response = []
            while True:
                left = deadline-time.monotonic()
                if left <= 0:
                    raise GTPError("GTP deadline exceeded")
                try:
                    line = self.lines.get(timeout=left)
                except queue.Empty as e:
                    raise GTPError("GTP deadline exceeded") from e
                if line is None:
                    raise GTPError("Engine exited")
                line = line.rstrip("\r\n")
                if not line:
                    if response:
                        break
                    continue
                response.append(line)
            header = re.fullmatch(r"([=?])(\d+)\s*(.*)", response[0])
            if not header or int(header[2]) != ident:
                raise GTPError("GTP protocol desynchronised")
            if header[1] == "?":
                raise GTPError(f"Engine rejected {command.split()[0]}: {header[3][:200]}")
            return "\n".join([header[3], *response[1:]]).strip()
        except (BrokenPipeError, OSError, GTPError):
            self.close()
            raise


@dataclass(frozen=True)
class Choice:
    kind: str
    point: tuple[int,int] | None = None
    label: str = "Резервный бот"


def legal(g, point):
    return not simulate(g["stones"],g["size"],*point,g["toMove"],
                        [h["stones"] for h in g["history"]])[2]


def heuristic(g, label="Резервный бот"):
    """Emergency fallback. It must never masquerade as an external engine."""
    if g["passes"] or g["moveNumber"] > g["size"]**2 * 2:
        return Choice("pass",label=label)
    size, color = g["size"], g["toMove"]
    free = [i for i, stone in enumerate(g["stones"]) if stone is None]
    random.shuffle(free)
    best = None
    snapshots = [f["stones"] for f in g["history"]]
    for i in free[:min(len(free), 8+strength_index(g["level"])*3)]:
        x,y = i%size,i//size
        stones,captures,err = simulate(g["stones"],size,x,y,color,snapshots)
        if err:
            continue
        board = Board.from_wire(size,stones)
        score = 5*captures+min(len(board.get_liberties(x,y)),4)+random.random()*2
        if best is None or score > best[0]:
            best = (score,x,y)
    if best:
        return Choice("move",best[1:],label)
    for i in free:
        point = i%size,i//size
        if legal(g,point):
            return Choice("move",point,label)
    return Choice("pass",label=label)


def executable(path):
    return shutil.which(path) or (path if Path(path).is_file() and os.access(path,os.X_OK) else None)


class Bot:
    """Configuration is controlled by the operator, never by client-supplied commands."""
    def __init__(self):
        mode = os.getenv("GO_BOT_ENGINE","auto").lower()
        if mode not in ("auto","gnugo","katago","heuristic"):
            raise ValueError("GO_BOT_ENGINE must be auto, gnugo, katago or heuristic")
        gnu = executable(os.getenv("GNUGO_BIN","gnugo")) or executable("/usr/games/gnugo")
        self.mode = ("gnugo" if gnu else "heuristic") if mode=="auto" else mode
        self.process = None
        self.lock = threading.Lock()
        self.timeout = max(1,min(90,float(os.getenv("GO_BOT_TIMEOUT","25"))))
        if self.mode == "gnugo":
            if not gnu:
                raise RuntimeError("GNU Go is not installed; set GNUGO_BIN or install gnugo")
            self.process = GTPProcess([gnu,"--mode","gtp","--chinese-rules",
                                       "--positional-superko","--cache-size","8","--level","1"])
        elif self.mode == "katago":
            binary = executable(os.getenv("KATAGO_BIN","katago"))
            model = os.getenv("KATAGO_MODEL","")
            human = os.getenv("KATAGO_HUMAN_MODEL","")
            config = os.getenv("KATAGO_CONFIG","")
            if not binary or not all(p and Path(p).is_file() for p in (model,human,config)):
                raise RuntimeError("KataGo requires KATAGO_BIN, KATAGO_MODEL, KATAGO_HUMAN_MODEL, KATAGO_CONFIG")
            visits = max(1,min(200,int(os.getenv("KATAGO_VISITS","8"))))
            self.process = GTPProcess([binary,"gtp","-model",model,"-human-model",human,
                                      "-config",config,"-override-config",
                                      f"maxVisits={visits},numSearchThreads=1,delayMoveScale=0,delayMoveMax=0,"
                                      "nnCacheSizePowerOfTwo=12,logToStderr=false,logAllGTPCommunication=false"])
        log.info("Configured Go bot: %s",self.mode)

    def label(self,level):
        if self.mode == "gnugo":
            return f"GNU Go · ур. {GNU_LEVELS[strength_index(level)]}"
        if self.mode == "katago":
            return f"KataGo · профиль {RANKS[strength_index(level)]}"
        return "Резервный бот"

    def close(self):
        with self.lock:
            if self.process:
                self.process.close()

    def choose(self,g):
        if not self.process:
            return heuristic(g)
        try:
            deadline = time.monotonic()+self.timeout
            with self.lock:
                kind, point = self._gtp(g,deadline)
            if point is not None and not legal(g,point):
                raise GTPError("Engine suggested a move forbidden by server rules")
            return Choice(kind,point,self.label(g["level"]))
        except (OSError,GTPError,ValueError) as e:
            log.warning("Bot %s failed: %s; using labelled fallback",self.mode,e)
            self.close()
            return heuristic(g)

    def _gtp(self,g,deadline):
        p = self.process
        size = g["size"]
        cmd = lambda line: p.command(line,deadline)
        # Rebuild from the active history every time, including after undo or a process restart.
        cmd(f"boardsize {size}")
        cmd("clear_board")
        if self.mode=="katago":
            cmd("kata-set-rules chinese")
            cmd("kata-set-rule ko POSITIONAL")
            cmd(f"kata-set-param humanSLProfile {human_profile(g['level'])}")
        else:
            cmd(f"level {GNU_LEVELS[strength_index(g['level'])]}")
        cmd(f"komi {float(g['komi'])}")
        start = g["history"][0]["stones"]
        handicap = [vertex(size,i%size,i//size) for i,s in enumerate(start) if s=="black"]
        if handicap:
            cmd("set_free_handicap "+" ".join(handicap))
        for prev, current in zip(g["history"],g["history"][1:]):
            point = current["lastMove"]
            v = vertex(size,point["x"],point["y"]) if point else "pass"
            cmd(f"play {prev['toMove']} {v}")
        # A rules/protocol mismatch must never silently give a move for a wrong position.
        actual_board = katago_stones(size,cmd("showboard")) if self.mode=="katago" else None
        for color in ("black","white"):
            expected = {vertex(size,i%size,i//size) for i,s in enumerate(g["stones"]) if s==color}
            actual = actual_board[color] if actual_board is not None else set(cmd("list_stones "+color).upper().split())
            if expected != actual:
                raise GTPError(f"Restored board differs for {color}")
        return parse_vertex(size,cmd("genmove "+g["toMove"]))
