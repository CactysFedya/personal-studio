"""One owner, one process. Serialized jobs, independent read snapshots."""

import json
import asyncio
from contextlib import closing, asynccontextmanager
from datetime import datetime, timezone
from threading import RLock
from dataclasses import dataclass
from fastapi import Request, HTTPException, Query
from .provider import GitHub, CATEGORIES, DEFAULT, ProviderError, slug
from .scheduler import AutoSync
from .jobs import JobQueue
from .cache_read import read_page
from .projection import revision as cache_revision, workspace_projection


def now():
    return datetime.now(timezone.utc).isoformat()


def event(db, rid, message):
    db.execute(
        "INSERT INTO git_events(repo,stamp,message) VALUES (?,?,?)",
        (rid, now(), message),
    )
    db.execute(
        "DELETE FROM git_events WHERE seq <= (SELECT max(seq)-1000 FROM git_events)"
    )


def register(db, aid, repo):
    db.execute(
        """INSERT INTO git_repos(id,full_name,payload) VALUES(?,?,?)
    ON CONFLICT(id) DO UPDATE SET full_name=excluded.full_name,payload=excluded.payload""",
        (repo["id"], repo["full_name"], json.dumps(repo)),
    )
    db.execute("INSERT OR IGNORE INTO git_access VALUES(?,?)", (aid, repo["id"]))


@dataclass(frozen=True)
class SyncResult:
    message: str
    failed: bool = False


def sync(db, client, rid, args):
    raw = db.execute("SELECT settings FROM git_repos WHERE id=?", (rid,)).fetchone()
    if not raw:
        raise ProviderError("Репозиторий не найден", 404)
    settings = dict(categories=DEFAULT, auto=False, minutes=5, pages=5, branch="")
    settings.update(json.loads(raw[0]))
    for k in settings:
        if k in args:
            settings[k] = args[k]
    kinds = settings["categories"]
    if (
        not isinstance(kinds, list)
        or not all(k in CATEGORIES for k in kinds)
        or not 1 <= int(settings["pages"]) <= 100
        or not 1 <= int(settings["minutes"]) <= 1440
        or not isinstance(settings["branch"], str)
        or not isinstance(settings["auto"], bool)
    ):
        raise ProviderError("Проверьте параметры", 400)
    if args.get("saveOnly"):
        db.execute(
            "UPDATE git_repos SET settings=? WHERE id=?", (json.dumps(settings), rid)
        )
        event(db, rid, "Настройки сохранены")
        return SyncResult("Настройки сохранены")
    results = {}
    errors = []
    repo = None
    try:
        repo = client.repository(rid)
        if repo["id"] != rid:
            raise ProviderError("Изменился идентификатор")
        branch = settings["branch"] or repo["default_branch"]
        if args.get("pull"):
            results["detail"] = [
                client.pull_details(repo, args["pull"], int(settings["pages"]))
            ]
        elif args.get("path"):
            results["document"] = [client.document(repo, args["path"], branch)]
        else:
            for k in dict.fromkeys(kinds):
                try:
                    results[k] = client.fetch(repo, k, int(settings["pages"]), branch)
                except ProviderError as exc:
                    errors.append(k + " · " + str(exc))
                    if exc.status in (401, 429):
                        break
    except ProviderError as exc:
        errors.append(str(exc))
    changed = 0
    if repo:
        db.execute(
            "UPDATE git_repos SET full_name=?,payload=? WHERE id=?",
            (repo["full_name"], json.dumps(repo), rid),
        )
    for k, records in results.items():
        old = {
            i: (p, s)
            for i, p, s in db.execute(
                "SELECT uid,payload,stale FROM git_cache WHERE repo=? AND kind=?",
                (rid, k),
            )
        }
        for obj in records:
            uid = obj["id"]
            payload = json.dumps(obj, sort_keys=True)
            if old.pop(uid, None) == (payload, 0):
                continue
            db.execute(
                "INSERT OR REPLACE INTO git_cache VALUES(?,?,?,?,0)",
                (rid, k, uid, payload),
            )
            changed += 1
        if k not in ("document", "detail"):
            for uid, (_, stale) in old.items():
                if not stale:
                    db.execute(
                        "UPDATE git_cache SET stale=1 WHERE repo=? AND kind=? AND uid=?",
                        (rid, k, uid),
                    )
                    changed += 1
    error = " · ".join(errors)
    if args.get("pull") or args.get("path"):
        previous = db.execute(
            "SELECT error FROM git_repos WHERE id=?", (rid,)
        ).fetchone()[0]
        if previous and not error:
            event(db, rid, f"Изменений · {changed}")
            return SyncResult(f"Изменений · {changed}")
    db.execute(
        "UPDATE git_repos SET settings=?,updated=coalesce(?,updated),error=? WHERE id=?",
        (
            json.dumps(settings),
            None if errors or args.get("path") or args.get("pull") else now(),
            error,
            rid,
        ),
    )
    message = f"Изменений · {changed}" + (" · " + error if error else "")
    event(db, rid, message)
    return SyncResult(message, bool(errors))


def mount(app, connect):
    providers = {}
    lock = RLock()
    jobs = JobQueue(lock)
    scheduler = AutoSync(connect, providers, lock, sync, event, jobs=jobs)
    previous_lifespan = app.router.lifespan_context

    @asynccontextmanager
    async def lifespan(application):
        async with previous_lifespan(application) as state:
            scheduler.start()
            try:
                yield state
            finally:
                await asyncio.to_thread(scheduler.stop)
                with lock:
                    for provider in providers.values():
                        provider.close()
                    providers.clear()

    app.router.lifespan_context = lifespan

    @app.get("/api/git/jobs")
    def job_status():
        return {"jobs": jobs.snapshot()}

    @app.get("/api/git/rows")
    def cache_rows(
        repo: str = Query(min_length=1, max_length=128),
        kind: str = Query(min_length=1, max_length=32),
        limit: int = Query(default=100, ge=1, le=200),
        after: str | None = Query(default=None, max_length=2048),
        q: str = Query(default="", max_length=300),
        state: str = Query(default="", max_length=32),
        uid: str | None = Query(default=None, max_length=2048),
        issue: int | None = Query(default=None, ge=1),
    ):
        if kind not in (*CATEGORIES, "document", "detail"):
            raise HTTPException(422, "Unknown cache category")
        if issue is not None and kind != "comments":
            raise HTTPException(422, "Issue filter requires comments")
        with closing(connect()) as db:
            db.execute("BEGIN")
            return read_page(db, repo, kind, limit, after, q, state, uid, issue)

    @app.get("/api/git/view")
    def view(scope: str = Query(default="full", pattern="^(full|workspace)$"),
             since: str | None = Query(default=None, max_length=64)):
        with closing(connect()) as db:
            db.execute("BEGIN")
            accounts = [
                dict(id=i, login=l, avatar=a, refreshed=t, connected=i in providers)
                for i, l, a, t in db.execute(
                    "SELECT id,login,avatar,refreshed FROM git_accounts"
                )
            ]
            access = {}
            for a, r in db.execute("SELECT account,repo FROM git_access"):
                access.setdefault(r, []).append(a)
            repos = [
                dict(
                    json.loads(p),
                    settings=json.loads(s),
                    updated=t,
                    error=e,
                    accounts=access.get(i, []),
                )
                for i, p, s, t, e in db.execute(
                    "SELECT id,payload,settings,updated,error FROM git_repos ORDER BY full_name"
                )
            ]
            events = [
                dict(repo=r, stamp=t, message=m)
                for r, t, m in db.execute(
                    "SELECT repo,stamp,message FROM git_events ORDER BY seq DESC LIMIT 300"
                )
            ]
            result = dict(accounts=accounts, repos=repos, events=events)
            if scope == "workspace":
                version = cache_revision(accounts, repos, events)
                if since == version:
                    return {"unchanged": True, "revision": version}
                return dict(result, revision=version, **workspace_projection(db, repos))
            rows = [
                dict(json.loads(p), repo=r, kind=k, stale=bool(s))
                for r, k, s, p in db.execute(
                    "SELECT repo,kind,stale,payload FROM git_cache"
                )
            ]
            return dict(result, rows=rows)

    @app.post("/api/git/{action}")
    def run(action: str, request: Request, args: dict):
        origin = request.headers.get("origin")
        native = request.headers.get("authorization") and origin in (
            "tauri://localhost",
            "http://tauri.localhost",
            "https://tauri.localhost",
            "http://localhost:5173",
        )
        if request.headers.get("x-studio") != "1" or (
            origin and origin != str(request.base_url).rstrip("/") and not native
        ):
            raise HTTPException(403)
        # Only known action names and a numeric repository id enter the journal.
        if action not in ("pause", "clear", "connect", "disconnect", "sync", "refresh", "register"):
            raise HTTPException(404)
        rid = args.get("repo", "")
        if not isinstance(rid, str):
            raise HTTPException(400, "Проверьте данные API")
        job_repo = rid if rid.isascii() and rid.isdigit() and len(rid) <= 32 else ""
        with jobs.manual(action, job_repo) as outcome, closing(connect()) as db, db:
            aid = args.get("account", "")
            client = None
            try:
                if action in ("pause", "clear"):
                    db.execute(
                        "UPDATE git_repos SET settings=json_set(settings,'$.auto',json('false')) WHERE id=?",
                        (rid,),
                    )
                    if action == "clear":
                        db.execute("DELETE FROM git_cache WHERE repo=?", (rid,))
                        db.execute(
                            "UPDATE git_repos SET updated=NULL,error=NULL WHERE id=?",
                            (rid,),
                        )
                        for provider in providers.values():
                            provider.cache.clear()
                    msg = "Автообновление остановлено" + (
                        " · кеш очищен" if action == "clear" else ""
                    )
                    event(db, rid, msg)
                    return {"message": msg}
                if action == "connect":
                    token = args.pop("token", "")
                    if (
                        not isinstance(token, str)
                        or not 1 <= len(token) <= 512
                        or not token.isascii()
                        or not token.isprintable()
                        or " " in token
                    ):
                        raise ProviderError("Проверьте токен", 400)
                    client = GitHub(token)
                elif action == "disconnect":
                    if aid in providers:
                        providers.pop(aid).close()
                    db.execute("UPDATE git_accounts SET enabled=0 WHERE id=?", (aid,))
                    event(db, None, "Аккаунт отключён")
                    return {"message": "Сеанс завершён, кеш сохранён"}
                elif action == "sync":
                    ids = [
                        a
                        for (a,) in db.execute(
                            "SELECT account FROM git_access WHERE repo=?", (rid,)
                        )
                        if a in providers
                    ]
                    if not aid and ids:
                        aid = ids[0]
                    if aid not in ids:
                        raise ProviderError("Подключите аккаунт с доступом", 403)
                client = client or providers.get(aid)
                if not client:
                    raise ProviderError("Подключите GitHub", 401)
                if action in ("connect", "refresh"):
                    profile = client.validate()
                    if not profile or (action == "refresh" and profile["id"] != aid):
                        raise ProviderError("Проверьте аккаунт", 401)
                    aid = profile["id"]
                    repos = client.repositories()
                    db.execute(
                        "INSERT OR REPLACE INTO git_accounts VALUES(?,?,?,?,1)",
                        (aid, profile["login"], profile["avatar"], now()),
                    )
                    db.execute("DELETE FROM git_access WHERE account=?", (aid,))
                    for r in repos:
                        register(db, aid, r)
                    msg = f"{profile['login']} · репозиториев {len(repos)}"
                    event(db, None, msg)
                    db.commit()
                    if action == "connect":
                        if aid in providers:
                            providers[aid].close()
                        providers[aid] = client
                    return {"message": msg}
                if action == "register":
                    repo = client.repository(slug(args["url"]))
                    register(db, aid, repo)
                    event(db, repo["id"], "Репозиторий добавлен")
                    return {"repo": repo, "message": repo["full_name"]}
                if action == "sync":
                    try:
                        result = sync(db, client, rid, args)
                        outcome.failed = result.failed
                        return {"message": result.message}
                    finally:
                        if not (args.get("pull") or args.get("path") or args.get("saveOnly")):
                            scheduler.attempted_now(rid)
                raise HTTPException(404)
            except ProviderError as exc:
                raise HTTPException(exc.status, str(exc)) from None
            except (TypeError, KeyError, ValueError, AttributeError):
                raise HTTPException(400, "Проверьте данные API") from None
            finally:
                if action == "connect" and client and client not in providers.values():
                    client.close()

    return scheduler
