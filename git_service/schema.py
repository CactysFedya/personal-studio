"""Additive migration. Called inside an immediate transaction on an old database."""

DDL = [
    "CREATE INDEX IF NOT EXISTS by_kind ON records(kind)",
    "CREATE INDEX IF NOT EXISTS by_folder ON records(json_extract(payload,'$.folder'))",
    """CREATE TABLE IF NOT EXISTS git_accounts(
        id TEXT PRIMARY KEY, login TEXT NOT NULL, avatar TEXT, refreshed TEXT, enabled INTEGER NOT NULL DEFAULT 1)""",
    """CREATE TABLE IF NOT EXISTS git_repos(
        id TEXT PRIMARY KEY, full_name TEXT NOT NULL, payload TEXT NOT NULL,
        settings TEXT NOT NULL DEFAULT '{}', updated TEXT, error TEXT)""",
    """CREATE TABLE IF NOT EXISTS git_access(
        account TEXT REFERENCES git_accounts(id), repo TEXT REFERENCES git_repos(id),
        PRIMARY KEY(account,repo))""",
    """CREATE TABLE IF NOT EXISTS git_cache(
        repo TEXT REFERENCES git_repos(id) ON DELETE CASCADE,
        kind TEXT, uid TEXT, payload TEXT NOT NULL, stale INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(repo,kind,uid))""",
    """CREATE TABLE IF NOT EXISTS git_events(
        seq INTEGER PRIMARY KEY, repo TEXT, stamp TEXT, message TEXT)""",
    "CREATE INDEX IF NOT EXISTS by_repo_time ON git_events(repo,stamp)",
]


def migrate(db):
    if db.execute("PRAGMA user_version").fetchone()[0] < 3:
        with db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute("PRAGMA user_version").fetchone()[0] >= 3:
                return
            for sql in DDL:
                db.execute(sql)
            db.execute("PRAGMA user_version=3")
