"""Single-owner snapshot API. Serve only on loopback."""
import logging
from git_service.schema import migrate
from git_service.service import mount
from local_mail import router as mail_router
from workspace_store import migrate_workspace, payloads, save_snapshot
import sqlite3
from contextlib import closing
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from workspace_contracts import Entry, Bundle, WorkspaceChanges, codec
from workspace_rules import WorkspaceValidationError, validate_workspace

app = FastAPI(docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])
database = Path("studio.sqlite3")


def validate(items: list[Entry]):
    """Translate domain invariant errors at the HTTP boundary."""
    try:
        validate_workspace(items)
    except WorkspaceValidationError as exc:
        raise HTTPException(422, str(exc)) from exc


def connect():
    db = sqlite3.connect(database)
    db.execute("CREATE TABLE IF NOT EXISTS backup (id INTEGER PRIMARY KEY, payload BLOB)")
    if db.execute("PRAGMA user_version").fetchone()[0] < 2:
        with db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute("PRAGMA user_version").fetchone()[0] < 2:
                db.execute("CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, demo INTEGER NOT NULL)")
                db.execute("CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, kind TEXT, due TEXT, payload TEXT NOT NULL)")
                db.execute("CREATE INDEX IF NOT EXISTS by_due ON records(kind, due)")
                db.execute("PRAGMA user_version=2")
    db.execute("PRAGMA foreign_keys=ON")
    migrate(db)
    migrate_workspace(db)
    return db


@app.get("/api/workspace")
def load():
    with closing(connect()) as db:
        db.execute("BEGIN")
        state = db.execute("SELECT revision,demo FROM state").fetchone()
        if not state:
            return {"revision": 0}
        return dict(revision=state[0], demo=bool(state[1]), items=[
            Entry.model_validate_json(payload).model_dump(exclude_none=True)
            for payload in payloads(db)])


@app.put("/api/workspace")
def write(items: Bundle, revision: int):
    validate(items.items)
    with closing(connect()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT revision FROM state").fetchone()
        if revision != (row[0] if row else 0):
            raise HTTPException(409, "Revision conflict")
        save_snapshot(db, ((r.id, r.type, r.date, r.model_dump_json(exclude_none=True))
                           for r in items.items))
        db.execute("INSERT OR REPLACE INTO state VALUES(1,?,?)", (revision+1,items.demo))
        return {"revision": revision+1}



@app.patch("/api/workspace")
def patch_workspace(changes: WorkspaceChanges, revision: int):
    """Apply a batch atomically; preserve snapshot validation and ordering."""
    with closing(connect()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT revision FROM state").fetchone()
        if revision != (row[0] if row else 0):
            raise HTTPException(409, "Revision conflict")
        updates = {item.id: item for item in changes.upserts}
        deletes = set(changes.deletes)
        if (len(updates) != len(changes.upserts)
                or len(deletes) != len(changes.deletes)
                or updates.keys() & deletes):
            raise HTTPException(422, "Duplicate or conflicting changes")
        records = {item.id: item for item in
                   (Entry.model_validate_json(payload) for payload in payloads(db))}
        if not deletes <= records.keys():
            raise HTTPException(422, "Unknown deleted record")
        for uid in deletes:
            del records[uid]
        records.update(updates)
        if len(records) > 50000:
            raise HTTPException(422, "Too many records")
        if changes.order is not None:
            if len(changes.order) != len(records) or set(changes.order) != records.keys():
                raise HTTPException(422, "Invalid record order")
            items = [records[uid] for uid in changes.order]
        else:
            items = list(records.values())
        validate(items)
        save_snapshot(db, ((r.id, r.type, r.date, r.model_dump_json(exclude_none=True))
                           for r in items))
        db.execute("INSERT OR REPLACE INTO state VALUES(1,?,?)", (revision+1, changes.demo))
        return {"revision": revision+1}


@app.post("/api/backup")
def save(items: Bundle):
    validate(items.items)
    with closing(connect()) as db, db:
        cursor = db.execute("INSERT INTO backup(payload) VALUES (?)", (codec.dump_json(items),))
        logging.info("Snapshot %s", cursor.lastrowid)
        return {"id": cursor.lastrowid}


@app.get("/api/backup", response_model_exclude_none=True)
def latest() -> Bundle:
    with closing(connect()) as db:
        row = db.execute("SELECT payload FROM backup ORDER BY id DESC LIMIT 1").fetchone()
        if not row:
            raise HTTPException(404, "No backups")
        return codec.validate_json(row[0])


app.include_router(mail_router)
mount(app, connect)
app.mount("/", StaticFiles(directory=Path(__file__).parent / "dist", html=True))
