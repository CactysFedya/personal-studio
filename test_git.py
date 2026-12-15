"""Synthetic GitHub transport. No outgoing requests or real credentials."""

import base64, sqlite3, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
import httpx
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
import backend
from git_service.service import mount
from git_service.provider import GitHub, CATEGORIES


class Fixture:
    def __init__(self):
        self.errors = {}
        self.calls = []
        self.title = "Проверить сборку macOS"
        self.state = "open"
        self.removed = False
        self.name = "demo-lab/observatory"

    def provider(self, token):
        return GitHub(token, httpx.MockTransport(self.handle))

    def handle(self, req):
        assert req.url.host == "api.github.com"
        path = req.url.path
        assert (
            req.method == "GET" or path == "/graphql" and b"mutation" not in req.content
        )
        self.calls.append(req)
        reply = lambda x, **kw: httpx.Response(200, json=x, **kw)
        if path in self.errors:
            return httpx.Response(self.errors[path])
        if req.headers["authorization"].endswith("invalid"):
            return httpx.Response(401)
        user = dict(login="demo-lab", id=11)
        author = dict(login="demo-alex", id=12)
        if path == "/user":
            return reply(user)
        repo = dict(
            id=42,
            full_name=self.name,
            name=self.name.split("/")[1],
            owner=user,
            default_branch="main",
            language="Python",
            visibility="public",
            topics=["science", "demo"],
            updated_at="2026-03-15",
            description="Демо · Система планирования наблюдений",
            html_url="https://github.com/" + self.name,
        )
        if path == "/user/repos":
            if req.url.params["page"] == "1":
                return reply(
                    [repo], headers={"link": '<https://example.invalid>; rel="next"'}
                )
            return reply(
                [dict(repo, id=43, name="catalog", full_name="demo-lab/catalog")]
            )
        if path == "/repositories/42" or path == "/repos/" + self.name:
            return reply(repo)
        if path == "/repositories/43":
            return reply(
                dict(repo, id=43, name="catalog", full_name="demo-lab/catalog")
            )
        if path == "/graphql":
            return reply({"data": {"repository": {"projectsV2": {"nodes": []}}}})
        if path.endswith("/issues"):
            if self.removed:
                return reply([])
            return reply(
                [
                    dict(
                        id=10,
                        number=7,
                        title=self.title,
                        state=self.state,
                        body="Собрать пакет и проверить **подпись**.",
                        assignees=[author],
                        labels=[{"name": "desktop"}],
                        user=user,
                    ),
                    dict(id=99, pull_request={}),
                ]
            )
        if path.endswith("/pulls/8"):
            return reply(dict(id=99, head={"sha": "bcad331"}, mergeable=True))
        if path.endswith("/check-runs"):
            return reply({"check_runs": [dict(name="build", conclusion="success")]})
        if path.endswith("/pulls"):
            return reply(
                [
                    dict(
                        id=99,
                        number=8,
                        title="Проверка входных данных каталога",
                        head={"ref": "validation", "sha": "bcad331"},
                        base={"ref": "main"},
                        state="open",
                        user=author,
                        requested_reviewers=[user],
                    )
                ]
            )
        if path.endswith("/branches"):
            return reply(
                [
                    dict(name=n, commit={"sha": "e428cab"}, protected=n == "main")
                    for n in ("main", "validation", "docs")
                ]
            )
        if path.endswith("/commits"):
            return reply(
                [
                    dict(
                        sha="e428cab",
                        commit={
                            "message": "Обновить схему",
                            "author": {"name": "Alex", "date": "2026-03-15"},
                        },
                    )
                ]
            )
        if path.endswith("/actions/runs"):
            return reply(
                {
                    "workflow_runs": [
                        dict(
                            id=45,
                            name="Desktop · macOS",
                            conclusion="success",
                            head_branch="main",
                        ),
                        dict(
                            id=46,
                            name="Unit tests",
                            status="in_progress",
                            head_branch="validation",
                        ),
                    ]
                }
            )
        if path.endswith("/readme") or "/contents/" in path:
            if req.headers.get("if-none-match") == '"sample"':
                return httpx.Response(304)
            text = "# Observatory\n\nДемонстрационный репозиторий.\n\n## Сборка\n\n```bash\npython -m unittest\n```"
            return reply(
                dict(
                    content=base64.b64encode(text.encode()).decode(),
                    encoding="base64",
                    sha="abc",
                    path="README.md",
                    html_url=repo["html_url"] + "/blob/main/README.md",
                ),
                headers={"etag": '"sample"'},
            )
        if "/git/trees/" in path:
            return reply({"tree": [dict(type="blob", path="README.md", sha="abc")]})
        if path.endswith("/contributors"):
            return reply([author])
        return reply([])


class Tests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        old = backend.database
        self.addCleanup(setattr, backend, "database", old)
        backend.database = Path(tmp.name) / "test.sqlite"
        self.mock = Fixture()
        self.enterContext(patch("git_service.service.GitHub", self.mock.provider))
        app = FastAPI()
        self.scheduler = mount(app, backend.connect)
        self.api = TestClient(
            app, base_url="http://localhost", headers={"X-Studio": "1"}
        )
        self.addCleanup(self.api.close)

    def post(self, path="sync", **args):
        return self.api.post("/api/git/" + path, json=dict(repo="42", **args))

    def view(self):
        return self.api.get("/api/git/view").json()

    def login(self):
        self.assertEqual(self.post("connect", token="synthetic-only").status_code, 200)
        self.assertEqual(len(self.view()["repos"]), 2)

    def test_security(self):
        self.assertEqual(self.post("connect", token="invalid").status_code, 401)
        self.assertEqual(
            self.api.post(
                "/api/git/connect", headers={"origin": "https://example.org"}, json={}
            ).status_code,
            403,
        )
        self.login()
        self.assertEqual(
            self.post(
                "register", url="https://evil.invalid/a", account="11"
            ).status_code,
            400,
        )
        self.assertNotIn(b"synthetic-only", backend.database.read_bytes())
        self.assertNotIn("synthetic-only", str(self.view()))

    def test_refresh(self):
        self.login()
        self.assertEqual(self.post(categories=list(CATEGORIES)).status_code, 200)
        self.mock.state = "closed"
        self.post()
        self.mock.name = "demo-lab/sky"
        self.assertEqual(self.post().status_code, 200)
        self.assertTrue(any("if-none-match" in r.headers for r in self.mock.calls))
        issues = [x for x in self.view()["rows"] if x["kind"] == "issues"]
        self.assertEqual([x["state"] for x in issues], ["closed"])
        self.assertTrue(
            any(r["full_name"] == self.mock.name for r in self.view()["repos"])
        )
        self.mock.removed = True
        self.post()
        self.assertTrue(
            next(x["stale"] for x in self.view()["rows"] if x["kind"] == "issues")
        )
        self.post("disconnect", account="11")
        self.assertEqual(self.post().status_code, 403)
        self.assertTrue(self.view()["rows"])

    def test_details_and_clear(self):
        self.login()
        self.post(auto=True)
        self.post(pull=8)
        self.assertEqual(
            next(x for x in self.view()["rows"] if x["kind"] == "detail")["checks"][0][
                "status"
            ],
            "success",
        )
        self.post("pause")
        self.assertFalse(any(x["settings"].get("auto") for x in self.view()["repos"]))
        self.post("clear")
        self.assertFalse(self.view()["rows"])

    def test_partial(self):
        self.login()
        self.post()
        for code in (403, 404, 401):
            self.mock.errors = {"/repos/" + self.mock.name + "/readme": code}
            self.assertIn("readme", self.post().json()["message"])
            self.assertTrue(
                any(
                    x["kind"] == "readme" and not x["stale"]
                    for x in self.view()["rows"]
                )
            )
        self.mock.errors = {}
        self.post()
        self.assertFalse(any(x["error"] for x in self.view()["repos"]))
        self.mock.errors = {"/repositories/42": 429}
        self.assertIn("Лимит", self.post().json()["message"])
        self.assertIn("Пауза", self.post().json()["message"])


    def test_auto_sync_without_browser_and_respects_pause(self):
        import time
        self.login()
        self.assertEqual(self.post(auto=True, minutes=1, categories=["issues"]).status_code, 200)
        clock = [time.time() + 120]
        self.scheduler.clock = lambda: clock[0]
        self.mock.state = "closed"
        self.assertTrue(self.scheduler.tick())
        self.assertEqual(next(x for x in self.view()["rows"] if x["kind"] == "issues")["state"], "closed")
        count = len(self.mock.calls)
        self.assertFalse(self.scheduler.tick())
        self.assertEqual(len(self.mock.calls), count)
        self.post("pause")
        clock[0] += 120
        self.assertFalse(self.scheduler.tick())
        self.assertEqual(len(self.mock.calls), count)

    def test_auto_retry_interval_and_cached_data(self):
        import time
        self.login()
        self.post(auto=True, minutes=1, categories=["issues"])
        clock = [time.time() + 120]
        self.scheduler.clock = lambda: clock[0]
        self.mock.errors = {"/repositories/42": 404}
        self.assertTrue(self.scheduler.tick())
        self.assertTrue(self.view()["repos"][0]["error"] or self.view()["repos"][1]["error"])
        self.assertTrue(any(x["kind"] == "issues" for x in self.view()["rows"]))
        count = len(self.mock.calls)
        self.assertFalse(self.scheduler.tick())
        self.assertEqual(len(self.mock.calls), count)
        self.mock.errors = {}
        clock[0] += 61
        self.assertTrue(self.scheduler.tick())
        self.assertFalse(any(x["error"] for x in self.view()["repos"]))
        self.post("disconnect", account="11")
        clock[0] += 120
        self.assertFalse(self.scheduler.tick())

    def test_auto_sync_skips_busy_lock_and_rate_limited_account(self):
        import time
        from threading import Event, Thread
        self.login()
        self.post(auto=True, minutes=1, categories=["issues"])
        self.scheduler.clock = lambda: time.time() + 120
        entered, release = Event(), Event()
        def hold():
            with self.scheduler.lock:
                entered.set()
                release.wait(5)
        thread = Thread(target=hold)
        thread.start()
        try:
            self.assertTrue(entered.wait(2))
            self.assertFalse(self.scheduler.tick())
        finally:
            release.set()
            thread.join(5)
        client = self.scheduler.providers["11"]
        client.blocked = self.scheduler.clock() + 120
        self.assertFalse(self.scheduler.tick())
        client.blocked = 0
        self.assertTrue(self.scheduler.tick())

    def test_scheduler_lifespan_stops_and_clears_session(self):
        app = FastAPI()
        scheduler = mount(app, backend.connect)
        with TestClient(app, base_url="http://localhost", headers={"X-Studio": "1"}) as api:
            self.assertTrue(scheduler.thread.is_alive())
            self.assertEqual(api.post("/api/git/connect", json={"token": "synthetic-only"}).status_code, 200)
            self.assertIn("11", scheduler.providers)
        self.assertIsNone(scheduler.thread)
        self.assertFalse(scheduler.providers)

    def test_job_status_reports_manual_and_auto_results(self):
        import time
        self.login()
        self.assertEqual(self.post(auto=True, minutes=1, categories=["issues"]).status_code, 200)
        jobs = self.api.get("/api/git/jobs").json()["jobs"]
        self.assertEqual(jobs[0]["status"], "completed")
        self.assertEqual(jobs[0]["source"], "manual")
        self.assertNotIn("synthetic-only", str(jobs))
        self.scheduler.clock = lambda: time.time() + 120
        self.mock.errors = {"/repositories/42": 404}
        self.assertTrue(self.scheduler.tick())
        job = self.api.get("/api/git/jobs").json()["jobs"][0]
        self.assertEqual((job["source"], job["status"], job["repo"]), ("auto", "failed", "42"))
        self.assertTrue(job["finished"])
        self.assertEqual(self.post("sync", categories=["invalid"]).status_code, 400)
        self.assertEqual(self.api.get("/api/git/jobs").json()["jobs"][0]["status"], "failed")


    def test_cache_pages_use_keyset_filter_and_limits(self):
        import json
        self.login()
        with backend.connect() as db:
            db.executemany("INSERT INTO git_cache VALUES(?,?,?,?,?)", [
                ("42", "issues", str(i).zfill(4), json.dumps({
                    "id": str(i).zfill(4), "title": "Проверка" if i % 2 == 0 else "Other",
                    "state": "open" if i % 2 == 0 else "closed",
                }), i == 2) for i in range(250)
            ])
            db.execute("INSERT INTO git_cache VALUES(?,?,?,?,0)",
                       ("43", "issues", "0000", '{"id":"0000","title":"Other repo"}'))
            db.execute("INSERT INTO git_cache VALUES(?,?,?,?,0)",
                       ("42", "pulls", "0000", '{"id":"0000","title":"PR"}'))
        url = "/api/git/rows"
        params = dict(repo="42", kind="issues", limit=100)
        first = self.api.get(url, params=params).json()
        self.assertEqual(len(first["rows"]), 100)
        self.assertEqual(first["next"], "0099")
        second = self.api.get(url, params=dict(params, after=first["next"])).json()
        third = self.api.get(url, params=dict(params, after=second["next"])).json()
        rows = first["rows"] + second["rows"] + third["rows"]
        self.assertEqual([x["id"] for x in rows], [str(i).zfill(4) for i in range(250)])
        self.assertTrue(all(x["repo"] == "42" and x["kind"] == "issues" for x in rows))
        self.assertTrue(rows[2]["stale"])
        self.assertEqual(len(third["rows"]), 50)
        self.assertIsNone(third["next"])
        filtered = self.api.get(url, params=dict(params, q="ПРОВЕРКА", state="open", limit=2)).json()
        self.assertEqual([x["id"] for x in filtered["rows"]], ["0000", "0002"])
        self.assertEqual(filtered["next"], "0002")
        self.assertEqual(self.api.get(url, params=dict(params, q="ПРОВЕРКА", state="closed")).json(), {"rows": [], "next": None})
        for invalid in [dict(params, limit=0), dict(params, limit=201), dict(params, kind="bad")]:
            self.assertEqual(self.api.get(url, params=invalid).status_code, 422)
        self.assertEqual(self.api.get(url, params=dict(params, after="9999")).json(), {"rows": [], "next": None})


    def test_workspace_projection_omits_technical_bodies_and_revalidates(self):
        import json
        self.login()
        self.assertEqual(self.post(categories=list(CATEGORIES)).status_code, 200)
        self.post(pull=8)
        with backend.connect() as db:
            user = dict(id="77", login="comment-only", avatar="")
            db.executemany("INSERT INTO git_cache VALUES(?,?,?,?,?)", [
                ("42", "comments", "001", json.dumps(dict(id="001", title="", body="private-comment-body",
                    issue_url="https://api.github.com/repos/demo-lab/observatory/issues/7", author=user)), 0),
                ("42", "comments", "002", json.dumps(dict(id="002", title="", body="unrelated-comment",
                    issue_url="https://api.github.com/repos/demo-lab/observatory/issues/17")), 0),
                ("42", "commits", "older", json.dumps(dict(id="older", sha="older", updated="2020-01-01",
                    title="old commit", body="large technical body")), 0),
            ])
        url = "/api/git/view"
        result = self.api.get(url, params={"scope":"workspace"}).json()
        self.assertTrue(result["rows"])
        self.assertEqual({x["kind"] for x in result["rows"]}, {"issues", "pulls", "readme"})
        self.assertNotIn("private-comment-body", str(result))
        self.assertNotIn("large technical body", str(result))
        self.assertNotIn("checks", str(result["rows"]))
        self.assertEqual(result["latest"]["42"]["sha"], "e428cab")
        self.assertTrue(any(x["login"] == "comment-only" and "Автор" in x["roles"] for x in result["participants"]))
        self.assertTrue(any(x["login"] == "demo-alex" for x in result["participants"]))
        self.assertIn("private-comment-body", str(self.view()))
        self.assertEqual(self.api.get(url, params={"scope":"workspace", "since":result["revision"]}).json(),
                         {"unchanged":True, "revision":result["revision"]})
        params = dict(repo="42", kind="comments", issue=7)
        comments = self.api.get("/api/git/rows", params=params).json()["rows"]
        self.assertEqual([x["id"] for x in comments], ["001"])
        detail = self.api.get("/api/git/rows", params=dict(repo="42", kind="detail", uid="99")).json()
        self.assertEqual(detail["rows"][0]["checks"][0]["status"], "success")
        branches = self.api.get("/api/git/rows", params=dict(repo="42", kind="branches")).json()["rows"]
        self.assertTrue(all(x["branchAuthor"] == "Alex" for x in branches))
        self.mock.state = "closed"
        self.post()
        updated = self.api.get(url, params={"scope":"workspace","since":result["revision"]}).json()
        self.assertNotEqual(updated["revision"], result["revision"])
        self.assertEqual(next(x for x in updated["rows"] if x["kind"] == "issues")["state"], "closed")
        self.assertEqual(self.post(saveOnly=True, minutes=10).status_code, 200)
        saved = self.api.get(url, params={"scope":"workspace", "since":updated["revision"]}).json()
        self.assertNotEqual(saved["revision"], updated["revision"])

    def test_migration(self):
        with sqlite3.connect(backend.database) as db:
            db.executescript(
                "PRAGMA user_version=2; CREATE TABLE records(id TEXT PRIMARY KEY,kind TEXT,due TEXT,payload TEXT NOT NULL); INSERT INTO records VALUES('a','tasks','','{}');"
            )
        db = backend.connect()
        self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 4)
        self.assertEqual(db.execute("select id from records").fetchone()[0], "a")
        db.close()
        with self.assertRaises(HTTPException):
            backend.validate(
                [backend.Entry.model_construct(id="1", type="folders", folder="1")]
            )


if __name__ == "__main__":
    import sys, uvicorn

    backend.database = Path(sys.argv[1])
    with patch("git_service.service.GitHub", Fixture().provider):
        uvicorn.run(backend.app, host="127.0.0.1", port=4386, log_level="warning")
