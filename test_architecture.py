"""Architecture contracts: inspect imports without loading application code."""
import ast
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PURE = {
    "workspace_rules.py": {"workspace_contracts"},
    "workspace_contracts.py": {"typing", "pydantic"},
    "workspace_store.py": {"sqlite3", "collections.abc"},
}
GIT = {
    "provider.py": {"base64", "re", "time", "collections", "typing", "urllib.parse", "httpx"},
    "jobs.py": {"collections", "contextlib", "dataclasses", "datetime", "threading"},
    "scheduler.py": {"json", "logging", "time", "contextlib", "datetime", "threading", ".jobs"},
    "cache_read.py": {"json"},
    "projection.py": {"hashlib", "json"},
    "schema.py": set(),
    "__init__.py": set(),
}


def imports(source):
    found = set()
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Import):
            found.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            found.add("." * node.level + (node.module or ""))
    return found


def invalid(source, allowed):
    return imports(source) - allowed


class ArchitectureTest(unittest.TestCase):
    def test_scanner_detects_nested_and_relative_imports(self):
        source = "import sqlite3, httpx\nfrom .jobs import Outcome\ndef f():\n    from backend import app"
        self.assertEqual(imports(source), {"sqlite3", "httpx", ".jobs", "backend"})
        self.assertEqual(invalid(source, {"sqlite3", ".jobs"}), {"httpx", "backend"})

    def test_workspace_layers_do_not_import_application_or_provider(self):
        for path, allowed in PURE.items():
            with self.subTest(path=path):
                self.assertEqual(invalid((ROOT / path).read_text(encoding="utf-8"), allowed), set())

    def test_git_internals_do_not_import_http_routes_or_workspace(self):
        for path, allowed in GIT.items():
            with self.subTest(path=path):
                self.assertEqual(invalid((ROOT / "git_service" / path).read_text(encoding="utf-8"), allowed), set())

    def test_git_package_has_explicit_boundary_for_every_module(self):
        # The HTTP composition root is the sole exception; it may mount routes.
        actual = {p.name for p in (ROOT / "git_service").glob("*.py")}
        self.assertEqual(actual, set(GIT) | {"service.py"})
