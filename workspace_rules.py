"""Domain invariants for the workspace, independent of HTTP and SQLite."""
from workspace_contracts import Entry


class WorkspaceValidationError(ValueError):
    pass


def validate_workspace(items: list[Entry]) -> None:
    if len(set(i.id for i in items)) != len(items):
        raise WorkspaceValidationError("Duplicate IDs")
    folders = {r.id: r.folder for r in items if r.type == "folders"}
    identities = set()
    checked = set()
    for r in items:
        for uid in r.identities or []:
            if uid in identities:
                raise WorkspaceValidationError("Duplicate external identity")
            identities.add(uid)
        path = set()
        parent = r.folder
        while parent and parent not in checked:
            if parent not in folders or parent in path:
                raise WorkspaceValidationError("Invalid project folder")
            path.add(parent)
            parent = folders[parent]
        checked.update(path)


