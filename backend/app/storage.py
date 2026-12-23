"""Transactional persistence. SQLite locally, PostgreSQL with DATABASE_URL."""
from contextlib import contextmanager
import json
import os
import sqlite3

SCHEMA = """
CREATE TABLE IF NOT EXISTS write_lock (id INTEGER PRIMARY KEY);
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, actor TEXT UNIQUE NOT NULL, email TEXT UNIQUE NOT NULL, name_key TEXT UNIQUE NOT NULL, name TEXT NOT NULL, avatar TEXT NOT NULL, password TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, actor TEXT NOT NULL, expires BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS registrations (actor TEXT PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS game_events (game_id TEXT NOT NULL, version INTEGER NOT NULL, event TEXT NOT NULL, actor TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(game_id,version));
CREATE TABLE IF NOT EXISTS invites (id TEXT PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS friendships (left_id INTEGER NOT NULL, right_id INTEGER NOT NULL, sender INTEGER NOT NULL, status TEXT NOT NULL, PRIMARY KEY(left_id,right_id));
CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, recipient INTEGER NOT NULL, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS login_limits (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires BIGINT NOT NULL);
"""
JSON_TABLES = {"games", "invites", "registrations"}


class DB:
    def __init__(self, url=None):
        self.url = url or os.environ.get("DATABASE_URL", "sqlite:///./go.sqlite3")
        self.after_game_commit = None
        self.postgres = self.url.startswith(("postgresql://", "postgres://"))
        if not self.postgres:
            if not self.url.startswith("sqlite:///"):
                raise ValueError("Use sqlite:/// or postgresql://")
            self.path = self.url.removeprefix("sqlite:///")
            if self.path == ":memory:":
                raise ValueError("Use a temporary file, not :memory:")

    def connect(self):
        if self.postgres:
            import psycopg
            from psycopg.rows import dict_row
            return psycopg.connect(self.url, row_factory=dict_row)
        conn = sqlite3.connect(self.path, timeout=20)
        conn.row_factory = sqlite3.Row
        return conn

    def init(self):
        conn = self.connect()
        try:
            for stmt in SCHEMA.split(";"):
                if stmt.strip():
                    conn.execute(stmt)
            conn.execute("INSERT INTO write_lock(id) VALUES (1) ON CONFLICT(id) DO NOTHING")
            conn.commit()
        finally:
            conn.close()

    @contextmanager
    def tx(self, write=True):
        conn = self.connect()
        try:
            if write:
                # A DB-wide write lock is simple and safe for this small MVP.
                if self.postgres:
                    conn.execute("SELECT id FROM write_lock WHERE id=1 FOR UPDATE")
                else:
                    conn.execute("BEGIN IMMEDIATE")
            tx = Tx(conn, self.postgres)
            yield tx
            conn.commit()
            if tx.game_changed and self.after_game_commit:
                self.after_game_commit()
        except BaseException:
            conn.rollback()
            raise
        finally:
            conn.close()


class Tx:
    def __init__(self, conn, postgres):
        self.conn, self.postgres = conn, postgres
        self.game_changed = False

    def execute(self, query, params=()):
        return self.conn.execute(query.replace("?", "%s") if self.postgres else query, params)

    def one(self, query, params=()):
        row = self.execute(query, params).fetchone()
        return dict(row) if row else None

    def all(self, query, params=()):
        return [dict(row) for row in self.execute(query, params).fetchall()]

    def get(self, table, key):
        assert table in JSON_TABLES
        column = "actor" if table == "registrations" else "id"
        row = self.one(f"SELECT payload FROM {table} WHERE {column}=?", (key,))
        return json.loads(row["payload"]) if row else None

    def put(self, table, key, payload):
        assert table in JSON_TABLES
        column = "actor" if table == "registrations" else "id"
        self.execute(f"INSERT INTO {table}({column},payload) VALUES (?,?) "
                     f"ON CONFLICT({column}) DO UPDATE SET payload=excluded.payload",
                     (key, json.dumps(payload, ensure_ascii=False)))

    def values(self, table):
        assert table in JSON_TABLES
        return [json.loads(row["payload"]) for row in self.all(f"SELECT payload FROM {table}")]

    def save_game(self, game, event, actor):
        # The authoritative state and the immutable event are committed together.
        self.game_changed = True
        game["version"] += 1
        self.put("games", game["id"], game)
        self.execute("INSERT INTO game_events(game_id,version,event,actor,payload) VALUES (?,?,?,?,?)",
                     (game["id"], game["version"], event, actor,
                      json.dumps({"moveNumber": game["moveNumber"], "phase": game["phase"],
                                  "stones": game["stones"], "toMove": game["toMove"],
                                  "captures": game["captures"], "lastMove": game["lastMove"],
                                  "result": game["result"]}, ensure_ascii=False)))
