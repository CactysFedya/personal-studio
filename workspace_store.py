"""SQLite workspace persistence; callers own the write transaction.

The snapshot API remains compatible with v0.5. Physical writes are limited
to inserted, removed or changed rows (including changed display positions).
"""
import sqlite3
from collections.abc import Iterable

RecordRow = tuple[str, str, str, str]


def migrate_workspace(db: sqlite3.Connection) -> None:
    """Preserve the original rowid order when upgrading schema 3 to 4."""
    if db.execute("PRAGMA user_version").fetchone()[0] >= 4:
        return
    with db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("PRAGMA user_version").fetchone()[0] >= 4:
            return
        db.execute("ALTER TABLE records ADD COLUMN position INTEGER NOT NULL DEFAULT 0")
        db.execute("UPDATE records SET position=rowid")
        db.execute("CREATE INDEX IF NOT EXISTS by_position ON records(position)")
        db.execute("PRAGMA user_version=4")


def payloads(db: sqlite3.Connection) -> Iterable[str]:
    for payload, in db.execute("SELECT payload FROM records ORDER BY position, rowid"):
        yield payload


def save_snapshot(db: sqlite3.Connection, rows: Iterable[RecordRow]) -> None:
    """Apply a snapshot delta without replacing unchanged records.

    Positions are normalized only when the relative order changes or the
    existing rows have non-contiguous positions. On migration rowid order
    remains authoritative until the first save.
    """
    incoming = list(rows)
    previous = {
        row[0]: row[1:]
        for row in db.execute("SELECT id,kind,due,payload,position FROM records")
    }
    incoming_ids = {row[0] for row in incoming}
    db.executemany("DELETE FROM records WHERE id=?",
                   ((uid,) for uid in previous.keys() - incoming_ids))
    # Preserve existing positions for unchanged relative order, including
    # gaps left by deletes. Otherwise assign positions deterministically.
    surviving = [uid for uid, _ in sorted(previous.items(), key=lambda item: item[1][3])
                 if uid in incoming_ids]
    new_ids = [row[0] for row in incoming if row[0] not in previous]
    same_order = [row[0] for row in incoming] == surviving + new_ids
    next_position = max((row[3] for row in previous.values()), default=0) + 1
    changed = []
    for index, (uid, kind, due, payload) in enumerate(incoming):
        if same_order and uid in previous:
            position = previous[uid][3]
        elif same_order:
            position = next_position
            next_position += 1
        else:
            position = index + 1
        fields = (kind, due, payload, position)
        if previous.get(uid) != fields:
            changed.append((uid, *fields))
    db.executemany(
        """INSERT INTO records(id,kind,due,payload,position) VALUES (?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,due=excluded.due,
            payload=excluded.payload,position=excluded.position""",
        changed,
    )
