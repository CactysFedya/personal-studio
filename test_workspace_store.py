"""Regression tests for incremental workspace persistence."""
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from fastapi.testclient import TestClient

import backend
from workspace_store import migrate_workspace


def item(uid, title=None, **extra):
    return dict(id=uid, type="tasks", title=title or uid, date="", time="",
                project="", body="", done=False, color="", star=False,
                priority="", **extra)


class WorkspaceDeltaTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        old = backend.database
        self.addCleanup(setattr, backend, "database", old)
        backend.database = Path(self.tmp.name) / "workspace.sqlite"
        self.api = TestClient(backend.app, base_url="http://localhost")
        self.addCleanup(self.api.close)

    def put(self, revision, items, demo=False):
        return self.api.put(f"/api/workspace?revision={revision}",
                            json=dict(items=items, demo=demo))

    def test_only_changed_rows_written(self):
        rows = [item("a"), item("b"), item("c")]
        self.assertEqual(self.put(0, rows).status_code, 200)
        with closing(backend.connect()) as db, db:
            db.executescript("""
                CREATE TABLE audit(op TEXT, id TEXT);
                CREATE TRIGGER inserted AFTER INSERT ON records BEGIN
                    INSERT INTO audit VALUES ('insert', NEW.id); END;
                CREATE TRIGGER changed AFTER UPDATE ON records BEGIN
                    INSERT INTO audit VALUES ('update', NEW.id); END;
                CREATE TRIGGER removed AFTER DELETE ON records BEGIN
                    INSERT INTO audit VALUES ('delete', OLD.id); END;
            """)
        rows[1]["title"] = "Изменено"
        self.assertEqual(self.put(1, rows).status_code, 200)
        with closing(backend.connect()) as db:
            self.assertEqual(db.execute("SELECT * FROM audit").fetchall(),
                             [("update", "b")])
        self.assertEqual(self.put(2, rows, demo=True).status_code, 200)
        with closing(backend.connect()) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM audit").fetchone()[0], 1)
        self.assertEqual(self.api.get("/api/workspace").json(),
                         dict(revision=3, demo=True, items=rows))

    def test_order_delete_insert_conflict_and_validation(self):
        a, b, c, d = [item(uid) for uid in "abcd"]
        self.assertEqual(self.put(0, [a, b, c]).status_code, 200)
        self.assertEqual(self.put(1, [c, a, d]).status_code, 200)
        self.assertEqual(self.put(1, [b]).status_code, 409)
        self.assertEqual(self.put(2, [a, a]).status_code, 422)
        self.assertEqual(self.api.get("/api/workspace").json(),
                         dict(revision=2, demo=False, items=[c, a, d]))
        self.assertEqual(self.put(2, []).status_code, 200)
        self.assertEqual(self.api.get("/api/workspace").json()["items"], [])

    def test_migration_preserves_order_payload_and_backup(self):
        import json
        with sqlite3.connect(backend.database) as db:
            db.executescript("""
                PRAGMA user_version=3;
                CREATE TABLE records(id TEXT PRIMARY KEY,kind TEXT,due TEXT,payload TEXT NOT NULL);
                CREATE TABLE state(id INTEGER PRIMARY KEY,revision INTEGER,demo INTEGER);
                INSERT INTO state VALUES(1,7,0);
                CREATE TABLE backup(id INTEGER PRIMARY KEY,payload BLOB);
                INSERT INTO backup VALUES(1,'{"items":[],"demo":false}');
            """)
            for uid in ["z", "a", "m"]:
                db.execute("INSERT INTO records VALUES (?,?,?,?)",
                           (uid, "tasks", "", json.dumps(item(uid))))
        with closing(backend.connect()) as db:
            self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 4)
            self.assertEqual(db.execute("SELECT id FROM records ORDER BY position").fetchall(),
                             [("z",), ("a",), ("m",)])
            migrate_workspace(db)
        self.assertEqual(self.api.get("/api/workspace").json(),
                         dict(revision=7, demo=False, items=[item(x) for x in ["z","a","m"]]))
        self.assertEqual(self.api.get("/api/backup").json(), dict(items=[], demo=False))
