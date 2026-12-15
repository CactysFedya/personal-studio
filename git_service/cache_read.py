"""Read-only, bounded keyset pagination of the local GitHub cache."""
import json


def _matches(payload, query):
    # Stored JSON may escape Unicode. Search decoded text, including Cyrillic.
    return int(query in json.dumps(json.loads(payload), ensure_ascii=False).casefold())


def read_page(db, repo, kind, limit=100, after=None, query="", state="", uid=None, issue=None):
    if not 1 <= limit <= 200:
        raise ValueError("Invalid page size")
    conditions = ["repo=?", "kind=?"]
    params = [repo, kind]
    if after is not None:
        conditions.append("uid>?")
        params.append(after)
    if uid is not None:
        conditions.append("uid=?")
        params.append(uid)
    if issue is not None:
        # Match the final numeric path component, not a substring.
        conditions.append("substr(json_extract(payload, '$.issue_url'), -length(?))=?")
        suffix = "/" + str(issue)
        params.extend([suffix, suffix])
    if state:
        conditions.append("json_extract(payload, '$.state')=?")
        params.append(state)
    if query:
        db.create_function("cache_matches", 2, _matches, deterministic=True)
        conditions.append("cache_matches(payload, ?)=1")
        params.append(query.casefold())
    rows = db.execute(
        "SELECT uid,stale,payload FROM git_cache WHERE "
        + " AND ".join(conditions) + " ORDER BY uid LIMIT ?",
        (*params, limit + 1),
    ).fetchall()
    page = rows[:limit]
    result = [dict(json.loads(payload), repo=repo, kind=kind, stale=bool(stale))
              for _, stale, payload in page]
    if kind == "branches":
        for row in result:
            author = db.execute(
                "SELECT json_extract(payload, '$.authorName') FROM git_cache "
                "WHERE repo=? AND kind='commits' AND uid=?",
                (repo, row.get("sha", "")),
            ).fetchone()
            if author and author[0]:
                row["branchAuthor"] = author[0]
    return {"rows": result, "next": page[-1][0] if len(rows) > limit else None}
