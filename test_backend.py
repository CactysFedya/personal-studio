import unittest
import tempfile
from pathlib import Path
from fastapi.testclient import TestClient
from fastapi import HTTPException
import backend


class SnapshotTest(unittest.TestCase):
    def test_duplicates(self):
        record = backend.Entry.model_construct(id="1")
        with self.assertRaises(HTTPException):
            backend.validate([record, record])

    def test_roundtrip(self):
        with tempfile.TemporaryDirectory() as folder:
            backend.database = Path(folder) / "test.sqlite"
            api = TestClient(backend.app, base_url="http://localhost")
            path = "/api/backup"
            self.assertEqual(api.get(path).status_code, 404)
            self.assertEqual(api.post(path, json=[{}]).status_code, 422)
            data = [dict(id="1", type="tasks", title="Тест", date="", time="", project="",
                         body="", done=False, color="", star=False, priority="")]
            data = dict(demo=False, items=data)
            self.assertEqual(api.post(path, json=data).status_code, 200)
            self.assertEqual(api.get(path).json(), data)
            api_path = "/api/workspace"
            self.assertEqual(api.get(api_path).json(), {"revision":0})
            self.assertEqual(api.put(api_path+"?revision=0",json=data).status_code,200)
            self.assertEqual(api.put(api_path+"?revision=0",json=data).status_code,409)
            self.assertEqual(api.get(api_path).json()["items"],data["items"])

            data["items"][0]["meta"] = {"custom:Курс": "Первый"}
            self.assertEqual(api.put(api_path+"?revision=1", json=data).status_code, 200)
            self.assertEqual(api.post(path, json=data).status_code, 200)
            self.assertEqual(api.get(path).json(), data)
            self.assertEqual(api.get(api_path).json()["items"], data["items"])

    def test_legacy(self):
        import sqlite3
        with tempfile.TemporaryDirectory() as folder:
            backend.database = Path(folder) / "old.sqlite"
            with sqlite3.connect(backend.database) as db:
                db.execute("CREATE TABLE backup (id INTEGER PRIMARY KEY,payload BLOB)")
                db.execute("INSERT INTO backup(payload) VALUES (?)",(b'{"items":[],"demo":true}',))
            self.assertTrue(backend.latest().demo)
            self.assertEqual(backend.load(),{"revision":0})
