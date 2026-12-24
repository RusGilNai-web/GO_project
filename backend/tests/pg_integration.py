"""Run API suite against a real PostgreSQL server; use only a disposable local instance.

GO_TEST_PG_ADMIN_URL=postgresql://user:password@localhost/postgres python tests/pg_integration.py
Creates and removes uniquely named databases; requires CREATEDB permission.
"""
import os
from pathlib import Path
import sys
import unittest
import uuid
from urllib.parse import urlsplit, urlunsplit

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import psycopg
from psycopg import sql
from fastapi.testclient import TestClient
from app.main import make_app
from test_api import ApiTests

ADMIN=os.environ["GO_TEST_PG_ADMIN_URL"]

class PgApiTests(ApiTests):
    def setUp(self):
        name="go_test_"+uuid.uuid4().hex[:12]
        with psycopg.connect(ADMIN,autocommit=True) as conn:
            conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
        def drop_database():
            with psycopg.connect(ADMIN,autocommit=True) as conn:
                conn.execute(sql.SQL("DROP DATABASE {}").format(sql.Identifier(name)))
        self.addCleanup(drop_database)
        url=urlsplit(ADMIN)
        self.url=urlunsplit(url._replace(path="/"+name))
        self.app=make_app(self.url)
        self.client=TestClient(self.app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__,None,None,None)

    def test_pool_reuses_postgres_connections(self):
        db=self.app.state.db
        pids=set()
        for _ in range(20):
            with db.tx(write=False) as tx:
                pids.add(tx.one("SELECT pg_backend_pid() AS pid")["pid"])
        self.assertLessEqual(len(pids),4)
        self.assertGreaterEqual(len(pids),1)
        self.assertEqual(db.pool.max_size,4)

if __name__=="__main__":
    result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(PgApiTests))
    sys.exit(not result.wasSuccessful())
