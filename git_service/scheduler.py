"""Single-process automatic synchronization with bounded retry intervals."""
import json
import logging
import time
from contextlib import closing
from datetime import datetime
from threading import Event, Thread

logger = logging.getLogger(__name__)


def timestamp(value):
    try:
        return datetime.fromisoformat(value).timestamp() if value else 0
    except (TypeError, ValueError, OverflowError):
        return 0


class AutoSync:
    def __init__(self, connect, providers, lock, sync, event, clock=time.time, interval=15, jobs=None):
        self.jobs = jobs
        self.connect = connect
        self.providers = providers
        self.lock = lock
        self.sync = sync
        self.event = event
        self.clock = clock
        self.interval = interval
        self.attempted = {}
        self.stop_event = Event()
        self.thread = None

    def attempted_now(self, rid):
        # Caller holds the same lock as manual commands.
        self.attempted[rid] = self.clock()

    def tick(self):
        """Run at most one due repository; never overlap a manual operation."""
        if not self.lock.acquire(blocking=False):
            return False
        try:
            if (not self.providers or self.stop_event.is_set()
                    or (self.jobs and self.jobs.has_manual_work())):
                return False
            now = self.clock()
            with closing(self.connect()) as db:
                access = {}
                for aid, rid in db.execute("SELECT account,repo FROM git_access ORDER BY account"):
                    client = self.providers.get(aid)
                    if client and getattr(client, "blocked", 0) <= now:
                        access.setdefault(rid, client)
                due = []
                for rid, raw, updated in db.execute("SELECT id,settings,updated FROM git_repos"):
                    settings = json.loads(raw)
                    if settings.get("auto") is not True or rid not in access:
                        continue
                    interval = max(60, min(86400, 60 * int(settings.get("minutes", 5))))
                    last = max(timestamp(updated), self.attempted.get(rid, 0))
                    if now - last >= interval:
                        due.append((last + interval, rid))
                if not due:
                    return False
                _, rid = min(due)
                # The queue tracks the automatic pass until its transaction commits.
                from contextlib import nullcontext
                from .jobs import Outcome
                tracked = self.jobs.automatic(rid) if self.jobs else nullcontext(Outcome())
                with tracked as outcome, db:
                    self.attempted_now(rid)
                    try:
                        result = self.sync(db, access[rid], rid, {})
                        outcome.failed = result.failed
                    except Exception:
                        db.rollback()
                        outcome.failed = True
                        db.execute("UPDATE git_repos SET error=? WHERE id=?",
                                   ("Ошибка автоматической синхронизации", rid))
                        self.event(db, rid, "Ошибка автоматической синхронизации")
                    finally:
                        self.attempted_now(rid)
                return True
        finally:
            self.lock.release()

    def _run(self):
        while not self.stop_event.wait(self.interval):
            try:
                self.tick()
            except Exception:
                # A temporary SQLite failure must not terminate the worker.
                logger.warning("GitHub automatic sync tick failed")

    def start(self):
        if self.thread and self.thread.is_alive():
            return
        self.stop_event.clear()
        self.thread = Thread(target=self._run, name="studio-github-sync", daemon=True)
        self.thread.start()

    def stop(self):
        self.stop_event.set()
        if self.thread:
            self.thread.join()
            self.thread = None
