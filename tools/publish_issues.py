"""Импорт задач из docs/roadmap.md через авторизованный GitHub CLI."""
import argparse
import json
from pathlib import Path
import re
import subprocess

REPO = "CactysFedya/personal-studio"
ROOT = Path(__file__).resolve().parents[1]


def api(path="", **fields):
    cmd = ["gh", "api", "repos/" + REPO + path]
    if fields:
        cmd.extend(["-X", "POST", "--input", "-"])
    return json.loads(subprocess.check_output(
        cmd, text=True, input=json.dumps(fields) if fields else None
    ))


def tasks():
    source = (ROOT / "docs/roadmap.md").read_text(encoding="utf-8")
    for section in source.split("\n## ")[1:]:
        header, meta, goal, criteria, check = section.strip().split("\n\n")
        code, name = header.split(" · ", 1)
        version, area = meta.split("**")[1].split(" · ")
        if not re.fullmatch(r"PS-\d{3}", code):
            raise ValueError(code)
        yield code, version, area, name, goal, criteria, check


def publish(write):
    rows = list(tasks())
    if len({row[0] for row in rows}) != len(rows):
        raise ValueError("Повтор кода")
    if not write:
        for code, version, area, name, *_ in rows:
            print(code, version, area, name)
        return
    repo = api()
    if not repo["private"] or repo["id"] != 1497263813:
        raise SystemExit("Требуется исходный приватный репозиторий")
    labels = {x["name"] for x in api("/labels?per_page=100")}
    versions = {x["title"]: x["number"] for x in api("/milestones?state=all&per_page=100")}
    existing = set()
    page = 1
    while True:
        batch = api(f"/issues?state=all&per_page=100&page={page}")
        existing.update(x["title"].split(":")[0] for x in batch if "pull_request" not in x)
        if len(batch) < 100:
            break
        page += 1
    for code, version, area, name, goal, criteria, check in rows:
        if code in existing:
            continue
        kind = "research" if code == "PS-005" else "enhancement"
        for label in (area, kind):
            if label not in labels:
                api("/labels", name=label, color="C65D14" if label == "research" else "2563EB")
                labels.add(label)
        if version not in versions:
            versions[version] = api("/milestones", title=version)["number"]
        body = (f"## Цель и объём работ\n{goal}\n\n## Компонент\n{area}\n\n"
                f"## Критерии приёмки\n{criteria}\n\n{check}\n\n"
                f"[План работ](https://github.com/{REPO}/blob/main/docs/roadmap.md)")
        issue = api("/issues", title=f"{code}: {name}", body=body,
                    labels=[area, kind], milestone=versions[version])
        print(issue["html_url"], flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--publish", action="store_true", help="Создать отсутствующие задачи в GitHub")
    publish(parser.parse_args().publish)
