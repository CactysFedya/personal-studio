"""Synthetic API benchmark. Execute separately in each checked-out revision.

No real databases, GitHub credentials, network requests, or application startup.
TestClient timings include in-process HTTP validation/serialization and SQLite,
but not a real socket, browser, or native desktop rendering.
"""
import argparse
import gc
import json
import platform
import sqlite3
import statistics
import subprocess
import sys
import tempfile
import time
import tracemalloc
from contextlib import closing
from pathlib import Path


def encoded(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def measure(call, repeats, reset=None):
    """Measure wall time separately from traced Python allocation peak."""
    samples = []
    for _ in range(repeats):
        if reset:
            reset()
        gc.collect()
        start = time.perf_counter()
        response = call()
        samples.append((time.perf_counter() - start) * 1000)
        require(response.status_code == 200, str(response.status_code))
    if reset:
        reset()
    gc.collect()
    tracemalloc.start()
    try:
        response = call()
        _, peak = tracemalloc.get_traced_memory()
    finally:
        tracemalloc.stop()
    require(response.status_code == 200, str(response.status_code))
    return dict(median_ms=round(statistics.median(samples), 3),
                samples_ms=[round(x, 3) for x in samples],
                python_peak_bytes=peak, response_bytes=len(response.content))


def records(count):
    return [dict(id=f"task-{i:06}", type="tasks", title=f"Задача {i}",
                 date="2026-12-01", time="", project="", body="Synthetic " * 20,
                 done=False, color="", star=False, priority="") for i in range(count)]


def workspace(backend, api, size, mode, repeats):
    items = records(size)
    initial = encoded(dict(items=items, demo=False))
    response = api.put("/api/workspace?revision=0", content=initial,
                       headers={"Content-Type": "application/json"})
    require(response.status_code == 200, "initial PUT failed")
    with closing(backend.connect()) as db, db:
        db.executescript("""
        CREATE TABLE audit(op TEXT);
        CREATE TRIGGER ai AFTER INSERT ON records BEGIN INSERT INTO audit VALUES('insert'); END;
        CREATE TRIGGER au AFTER UPDATE ON records BEGIN INSERT INTO audit VALUES('update'); END;
        CREATE TRIGGER ad AFTER DELETE ON records BEGIN INSERT INTO audit VALUES('delete'); END;
        """)
    rev = 1
    turn = 0
    body_bytes = 0

    def reset():
        with closing(backend.connect()) as db, db:
            db.execute("DELETE FROM audit")

    def change():
        nonlocal rev, turn, body_bytes
        turn += 1
        items[size // 2]["title"] = f"Updated {turn}"
        body = encoded(dict(items=items, demo=False) if mode == "baseline"
                       else dict(upserts=[items[size // 2]], deletes=[], demo=False))
        body_bytes = len(body)
        method = "PUT" if mode == "baseline" else "PATCH"
        response = api.request(method, f"/api/workspace?revision={rev}", content=body,
                               headers={"Content-Type": "application/json"})
        if response.status_code == 200:
            rev = response.json()["revision"]
        return response

    # Warm up both operations before taking measurements.
    require(change().status_code == 200, "warmup write failed")
    require(api.get("/api/workspace").status_code == 200, "warmup GET failed")
    update = measure(change, repeats, reset)
    update["request_bytes"] = body_bytes
    with closing(backend.connect()) as db:
        audit = dict(db.execute("SELECT op,count(*) FROM audit GROUP BY op"))
    update["record_mutations"] = audit
    expected = {"delete": size, "insert": size} if mode == "baseline" else {"update": 1}
    require(audit == expected, f"unexpected mutations: {audit}")
    read = measure(lambda: api.get("/api/workspace"), repeats)
    final = api.get("/api/workspace").json()
    require(final == dict(revision=rev, demo=False, items=items), "workspace data mismatch")
    return dict(records=size, update=update, read=read)


def cache(backend, api, size, mode, repeats):
    # One synthetic repository, 10% core issues and 90% technical comments.
    repo = dict(id="42", name="benchmark", full_name="synthetic/benchmark")
    with closing(backend.connect()) as db, db:
        db.execute("INSERT INTO git_repos(id,full_name,payload) VALUES(?,?,?)",
                   ("42", repo["full_name"], json.dumps(repo)))
        db.executemany("INSERT INTO git_cache VALUES(?,?,?,?,0)", (
            ("42", "issues" if i % 10 == 0 else "comments", f"{i:06}",
             json.dumps(dict(id=f"{i:06}", title=f"Object {i}", state="open",
                       body="Synthetic technical payload " * 40,
                       issue_url="https://api.github.com/repos/synthetic/benchmark/issues/1",
                       author=dict(id=str(i % 20), login=f"user-{i % 20}", avatar=""))))
            for i in range(size)
        ))
    url = "/api/git/view" + ("?scope=workspace" if mode == "current" else "")
    initial = api.get(url).json()
    require(len(initial["rows"]) == (size if mode == "baseline" else size // 10),
            "cache projection size mismatch")
    full_or_projection = measure(lambda: api.get(url), repeats)
    conditional_url = url + "&since=" + initial["revision"] if mode == "current" else url
    unchanged = measure(lambda: api.get(conditional_url), repeats)
    result = dict(rows=size, view=full_or_projection, unchanged_poll=unchanged)
    if mode == "current":
        require(api.get(conditional_url).json().get("unchanged") is True, "conditional mismatch")
        page_url = "/api/git/rows?repo=42&kind=comments&limit=100"
        page = api.get(page_url).json()
        require(len(page["rows"]) == 100 and page["next"], "page size mismatch")
        result["technical_page"] = measure(lambda: api.get(page_url), repeats)
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--mode", choices=["baseline", "current"], required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--sizes", type=int, nargs="+", default=[1000, 10000, 50000])
    parser.add_argument("--repeats", type=int, default=3)
    args = parser.parse_args()
    require(all(1000 <= n <= 50000 and n % 10 == 0 for n in args.sizes), "invalid sizes")
    require(1 <= args.repeats <= 10, "invalid repeat count")
    source = args.source.resolve()
    # StaticFiles validates directory existence at import, not the contents.
    (source / "dist").mkdir(exist_ok=True)
    sys.path.insert(0, str(source))
    import backend
    from fastapi.testclient import TestClient
    require(Path(backend.__file__).resolve().parent == source, "wrong backend imported")
    report = dict(mode=args.mode, commit=subprocess.check_output(
        ["git", "-C", str(source), "rev-parse", "HEAD"], text=True).strip(),
        python=platform.python_version(), platform=platform.platform(),
        sqlite=sqlite3.sqlite_version, repeats=args.repeats, workspace=[], cache=[])
    with tempfile.TemporaryDirectory(prefix="studio-benchmark-") as directory:
        for size in args.sizes:
            backend.database = Path(directory) / f"workspace-{size}.sqlite"
            with closing(TestClient(backend.app, base_url="http://localhost")) as api:
                report["workspace"].append(workspace(backend, api, size, args.mode, args.repeats))
            backend.database = Path(directory) / f"cache-{size}.sqlite"
            with closing(TestClient(backend.app, base_url="http://localhost")) as api:
                report["cache"].append(cache(backend, api, size, args.mode, args.repeats))
            print(f"{args.mode}: {size} records and cache rows verified", flush=True)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
