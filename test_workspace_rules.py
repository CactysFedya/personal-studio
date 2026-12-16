"""Domain rules are testable without importing the application or SQLite."""
import unittest
from workspace_contracts import Entry
from workspace_rules import validate_workspace, WorkspaceValidationError


def entry(uid, kind="tasks", **fields):
    return Entry(id=uid, type=kind, title=uid, date="", time="", project="",
                 body="", done=False, color="", star=False, priority="", **fields)


class WorkspaceRulesTest(unittest.TestCase):
    def test_domain_rules_accept_linked_records(self):
        validate_workspace([
            entry("root", "folders"), entry("child", "folders", folder="root"),
            entry("p", "projects", folder="child"),
            entry("t", identities=["github:user:7"]),
        ])

    def test_domain_rules_reject_duplicates_and_invalid_hierarchy(self):
        for records in (
            [entry("a"), entry("a")],
            [entry("a", identities=["github:user:7"]), entry("b", identities=["github:user:7"])],
            [entry("a", "folders", folder="b"), entry("b", "folders", folder="a")],
            [entry("a", folder="missing")],
        ):
            with self.subTest(records=records), self.assertRaises(WorkspaceValidationError):
                validate_workspace(records)
