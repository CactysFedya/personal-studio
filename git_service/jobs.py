"""Observable FIFO for one process. Never retain request arguments or secrets."""
from collections import deque
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from threading import Condition


def stamp():
    return datetime.now(timezone.utc).isoformat()


@dataclass
class Outcome:
    failed: bool = False


class JobQueue:
    def __init__(self, gate, history_limit=100):
        self.gate = gate
        self.condition = Condition()
        self.waiting = deque()
        self.claimed = False
        self.active = {}
        self.history = deque(maxlen=history_limit)
        self.sequence = 0

    def _new(self, action, repo, source):
        # The condition is held by the caller.
        self.sequence += 1
        job = dict(id=self.sequence, action=action, repo=repo, source=source,
                   status="queued", queued=stamp(), started=None, finished=None)
        self.active[job["id"]] = job
        return job

    def has_manual_work(self):
        with self.condition:
            return self.claimed or bool(self.waiting)

    def snapshot(self):
        with self.condition:
            return [dict(j) for j in self.active.values()] + [dict(j) for j in self.history]

    @contextmanager
    def _track(self, job):
        outcome = Outcome()
        with self.condition:
            job.update(status="running", started=stamp())
        try:
            yield outcome
        except BaseException:
            outcome.failed = True
            raise
        finally:
            with self.condition:
                job.update(status="failed" if outcome.failed else "completed", finished=stamp())
                self.active.pop(job["id"], None)
                self.history.appendleft(job)

    @contextmanager
    def manual(self, action, repo):
        with self.condition:
            job = self._new(action, repo, "manual")
            self.waiting.append(job["id"])
            self.condition.wait_for(lambda: not self.claimed and self.waiting[0] == job["id"])
            self.waiting.popleft()
            self.claimed = True
        try:
            # Do not hold the condition while waiting for the provider gate.
            with self.gate, self._track(job) as outcome:
                yield outcome
        finally:
            with self.condition:
                self.claimed = False
                self.condition.notify_all()

    @contextmanager
    def automatic(self, repo):
        """Called only while the shared provider gate is held."""
        with self.condition:
            job = self._new("sync", repo, "auto")
        with self._track(job) as outcome:
            yield outcome
