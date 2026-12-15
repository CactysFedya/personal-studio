"""Workspace projections, separate from full technical cache reads."""
import hashlib
import json

CORE_KINDS = ("issues", "pulls", "readme", "document")


def revision(accounts, repos, events):
    # All application cache mutations append a journal event. Include session
    # status and catalog data so reconnects/settings changes invalidate too.
    return hashlib.sha256(json.dumps(
        [accounts, repos, events], sort_keys=True, ensure_ascii=False
    ).encode()).hexdigest()


def workspace_projection(db, repos):
    rows = [
        dict(json.loads(payload), repo=repo, kind=kind, stale=bool(stale))
        for repo, kind, stale, payload in db.execute(
            "SELECT repo,kind,stale,payload FROM git_cache "
            "WHERE kind IN (?,?,?,?) ORDER BY repo,kind,uid", CORE_KINDS
        )
    ]
    people = {}

    def add(repo, user, roles, partial=None):
        if not user or not user.get("id") or not user.get("login"):
            return
        uid = str(user["id"])
        item = people.setdefault((repo, uid), dict(
            id=uid, login=user["login"], avatar=user.get("avatar") or "",
            repo=repo, kind="participant-summary", title="", stale=False,
            roles=[],
        ))
        for role in roles:
            if role and role not in item["roles"]:
                item["roles"].append(role)
        if partial:
            item["partial"] = partial

    # Decode only identity fields; technical bodies, files and checks are not
    # materialized as global records or sent to the browser.
    for repo, uid, login, avatar, roles, partial, author, assigned, reviewers in db.execute(
        """SELECT repo,uid,json_extract(payload,'$.login'),
        json_extract(payload,'$.avatar'),json_extract(payload,'$.roles'),
        json_extract(payload,'$.partial'),json_extract(payload,'$.author'),
        json_extract(payload,'$.assignees'),json_extract(payload,'$.reviewers')
        FROM git_cache WHERE stale=0 ORDER BY repo,kind,uid"""
    ):
        if login:
            add(repo, dict(id=uid, login=login, avatar=avatar),
                [", ".join(json.loads(roles or "[]")) or "Участник"], partial)
        if author:
            add(repo, json.loads(author), ["Автор"])
        for user in json.loads(assigned or "[]") or []:
            add(repo, user, ["Исполнитель"])
        for user in json.loads(reviewers or "[]") or []:
            add(repo, user, ["Ревью"])

    latest = {}
    for repo in repos:
        rid = repo["id"]
        summary = {}
        for kind, field in (("commits", "sha"), ("runs", "conclusion")):
            row = db.execute(
                """SELECT json_extract(payload, '$.' || ?)
                FROM git_cache WHERE repo=? AND kind=? AND stale=0
                ORDER BY coalesce(json_extract(payload,'$.updated'),'') DESC, uid DESC LIMIT 1""",
                (field, rid, kind),
            ).fetchone()
            if row:
                summary[field] = row[0]
        latest[rid] = summary
    return dict(rows=rows, participants=list(people.values()), latest=latest)
