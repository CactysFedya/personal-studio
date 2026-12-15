"""Single-owner snapshot API. Serve only on loopback."""
import logging
from git_service.schema import migrate
from git_service.service import mount
from local_mail import router as mail_router
from workspace_store import migrate_workspace, payloads, save_snapshot
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field, TypeAdapter, ConfigDict

app = FastAPI(docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])
database = Path("studio.sqlite3")


class Entry(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    id: str = Field(min_length=1)
    type: str
    title: str
    date: str
    time: str
    project: str
    body: str
    done: bool
    color: str
    star: bool
    priority: str
    folder: str | None = None
    links: list[str] | None = None
    identities: list[str] | None = None
    meta: dict[str, str] | None = None
    files: list[dict[str,str]] | None = None
    demo: bool | None = None
    status: str | None = None
    person: str | None = None
    parent: str | None = None
    tags: str | None = None
    checklist: str | None = None
    comments: str | None = None
    history: list[str] | None = None
    depends: str | None = None
    repeat: str | None = None
    alarm: str | None = None
    fired: str | None = None
    calendar: str | None = None
    details: str | None = None
    place: str | None = None
    endDay: str | None = None
    allDay: bool | None = None
    link: str | None = None
    milestone: str | None = None


Snapshot = Annotated[list[Entry], Field(max_length=50000)]
class Bundle(BaseModel):
    demo: bool
    items: Snapshot


class WorkspaceChanges(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    upserts: Snapshot = Field(default_factory=list)
    deletes: list[str] = Field(default_factory=list, max_length=50000)
    order: list[str] | None = Field(default=None, max_length=50000)
    demo: bool


codec = TypeAdapter(Bundle)


def validate(items: list[Entry]):
    if len(set(i.id for i in items)) != len(items):
        raise HTTPException(422, "Duplicate IDs")
    folders = {r.id: r.folder for r in items if r.type == "folders"}
    identities = set()
    checked = set()
    for r in items:
        for uid in r.identities or []:
            if uid in identities:
                raise HTTPException(422, "Duplicate external identity")
            identities.add(uid)
        path = set()
        parent = r.folder
        while parent and parent not in checked:
            if parent not in folders or parent in path:
                raise HTTPException(422, "Invalid project folder")
            path.add(parent)
            parent = folders[parent]
        checked.update(path)


def connect():
    db = sqlite3.connect(database)
    db.execute("CREATE TABLE IF NOT EXISTS backup (id INTEGER PRIMARY KEY, payload BLOB)")
    if db.execute("PRAGMA user_version").fetchone()[0] < 2:
        with db:
            db.execute("BEGIN IMMEDIATE")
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
