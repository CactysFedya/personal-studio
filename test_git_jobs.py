"""Deterministic tests of the provider queue, without network or React."""
import time
import unittest
from threading import Event, RLock, Thread
from git_service.jobs import JobQueue


class JobQueueTest(unittest.TestCase):
    def wait_for(self, predicate):
        deadline = time.monotonic() + 3
        while not predicate() and time.monotonic() < deadline:
            time.sleep(.005)
        self.assertTrue(predicate())

    def test_fifo_and_observable_states(self):
        gate = RLock()
        queue = JobQueue(gate)
        entered, release = Event(), Event()
        order = []

        def run(repo):
            with queue.manual("sync", repo):
                order.append(repo)
                if repo == "1":
                    entered.set()
                    release.wait(5)

        threads = [Thread(target=run, args=(str(i),)) for i in range(1, 4)]
        threads[0].start()
        try:
            self.assertTrue(entered.wait(2))
            threads[1].start()
            self.wait_for(lambda: len(queue.snapshot()) == 2)
            threads[2].start()
            self.wait_for(lambda: len(queue.snapshot()) == 3)
            self.assertEqual([j["status"] for j in queue.snapshot()],
                             ["running", "queued", "queued"])
            self.assertTrue(queue.has_manual_work())
        finally:
            release.set()
            for thread in threads:
                if thread.ident is not None:
                    thread.join(5)
        self.assertEqual(order, ["1", "2", "3"])
        self.assertTrue(all(j["status"] == "completed" for j in queue.snapshot()))
        self.assertFalse(queue.has_manual_work())

    def test_automatic_and_failed_outcomes_and_bounded_history(self):
        gate = RLock()
        queue = JobQueue(gate, history_limit=2)
        with gate, queue.automatic("42") as outcome:
            self.assertEqual(queue.snapshot()[0]["source"], "auto")
            outcome.failed = True
        self.assertEqual(queue.snapshot()[0]["status"], "failed")
        with self.assertRaises(RuntimeError):
            with queue.manual("connect", ""):
                raise RuntimeError("secret not retained")
        self.assertNotIn("secret", str(queue.snapshot()))
        self.assertEqual(queue.snapshot()[0]["status"], "failed")
        with queue.manual("pause", "42"):
            pass
        self.assertEqual(len(queue.snapshot()), 2)
        self.assertEqual(queue.snapshot()[0]["status"], "completed")
