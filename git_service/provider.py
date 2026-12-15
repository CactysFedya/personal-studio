"""Read-only provider interface. Every request stays on the GitHub API origin."""

import base64
import re
import time
from collections import OrderedDict
from typing import Protocol
from urllib.parse import quote

import httpx

API = "https://api.github.com"
CATEGORIES = (
    "readme",
    "issues",
    "comments",
    "labels",
    "milestones",
    "members",
    "pulls",
    "branches",
    "commits",
    "runs",
    "releases",
    "projects",
    "docs",
)
DEFAULT = ["readme", "issues", "labels", "milestones", "members", "pulls"]
PATHS = {
    "issues": "issues",
    "comments": "issues/comments",
    "pulls": "pulls",
    "labels": "labels",
    "milestones": "milestones",
    "branches": "branches",
    "commits": "commits",
    "runs": "actions/runs",
    "releases": "releases",
}


class ProviderError(Exception):
    def __init__(self, message, status=502):
        super().__init__(message)
        self.status = status


class RepositoryProvider(Protocol):
    def validate(self) -> dict: ...
    def repositories(self) -> list[dict]: ...
    def repository(self, ref: str) -> dict: ...
    def fetch(
        self, repo: dict, category: str, pages: int, branch: str
    ) -> list[dict]: ...


def slug(value):
    name = (
        value.strip()
        .removeprefix("https://github.com/")
        .rstrip("/")
        .removesuffix(".git")
    )
    if not re.fullmatch(r"[a-zA-Z0-9-]+/[a-zA-Z0-9._-]+", name) or name.split("/")[
        1
    ] in (".", ".."):
        raise ProviderError("Некорректный адрес github.com", 400)
    return name


def info(repo):
    fields = (
        "name",
        "full_name",
        "description",
        "visibility",
        "language",
        "default_branch",
        "updated_at",
        "pushed_at",
        "created_at",
        "topics",
        "archived",
        "permissions",
        "html_url",
    )
    return dict(
        {k: repo.get(k) for k in fields},
        id=str(repo["id"]),
        owner=user(repo.get("owner")),
    )


def user(x):
    return (
        {"id": str(x["id"]), "login": x["login"], "avatar": x.get("avatar_url", "")}
        if x and x.get("id") and x.get("login")
        else None
    )


def normalize(kind, x):
    if kind == "members":
        return user(x)
    obj = dict(
        id=str(x.get("id") or x.get("sha") or x.get("name")),
        title=x.get("title") or x.get("name") or x.get("tag_name") or "",
        body=x.get("body") or "",
        author=user(x.get("user") or x.get("author")),
        url=x.get("html_url", ""),
        updated=x.get("updated_at") or x.get("created_at") or "",
    )
    for key in (
        "number",
        "state",
        "state_reason",
        "created_at",
        "draft",
        "due_on",
        "open_issues",
        "closed_issues",
        "description",
        "color",
        "protected",
        "status",
        "conclusion",
        "head_branch",
        "head_sha",
        "tag_name",
        "prerelease",
        "published_at",
        "run_number",
        "issue_url",
    ):
        if key in x:
            obj[key] = x[key]
    if kind in ("issues", "pulls"):
        obj.update(
            labels=[l["name"] for l in x["labels"] if isinstance(l, dict)]
            if x.get("labels")
            else [],
            assignees=[user(a) for a in x.get("assignees", []) if user(a)],
            milestone=(x.get("milestone") or {}).get("title", ""),
        )
    if kind == "pulls":
        obj.update(
            head=x["head"]["ref"],
            base=x["base"]["ref"],
            sha=x["head"]["sha"],
            reviewers=[user(a) for a in x.get("requested_reviewers", []) if user(a)],
        )
        if x.get("merged_at"):
            obj["state"] = "merged"
    if kind == "commits":
        c = x["commit"]
        obj.update(
            title=c["message"].split("\n")[0],
            sha=x["sha"],
            updated=c["author"]["date"],
            authorName=c["author"]["name"],
            committer=user(x.get("committer")),
        )
    if kind == "branches":
        obj.update(sha=x["commit"]["sha"])
    if kind == "releases":
        obj["assets"] = [a["name"] for a in x.get("assets", [])]
    return obj


class GitHub:
    def __init__(self, token, transport=None):
        self.client = httpx.Client(
            headers={
                "Authorization": "Bearer " + token,
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2026-03-10",
            },
            timeout=15,
            trust_env=False,
            follow_redirects=False,
            transport=transport,
        )
        self.cache = OrderedDict()
        self.blocked = 0

    def close(self):
        self.client.close()
        self.cache.clear()

    def request(self, path, params=None, query=None):
        key = (path, str(params))
        prev = self.cache.get(key)
        headers = {"If-None-Match": prev[0]} if prev and not query else {}
        for attempt in range(3):
            if time.time() < self.blocked:
                raise ProviderError("Пауза из-за лимита API", 429)
            try:
                res = self.client.request(
                    "POST" if query else "GET",
                    API + path,
                    params=params,
                    json=query,
                    headers=headers,
                )
                if res.status_code < 500:
                    break
            except httpx.HTTPError:
                if attempt == 2:
                    raise ProviderError("GitHub недоступен") from None
            if attempt < 2:
                time.sleep(0.4 * 2**attempt)
        if res.status_code == 304 and prev:
            return prev[1:]
        if res.status_code == 429 or (
            res.status_code == 403
            and (
                res.headers.get("x-ratelimit-remaining") == "0"
                or "retry-after" in res.headers
            )
        ):
            self.blocked = max(
                time.time() + int(res.headers.get("retry-after", "60")),
                int(res.headers.get("x-ratelimit-reset", "0")),
            )
            raise ProviderError("Лимит GitHub API, повтор позже", 429)
        if res.status_code != 200:
            raise ProviderError(
                {
                    401: "Токен недействителен или отозван",
                    403: "Недостаточно прав",
                    404: "Не найдено или нет доступа",
                    301: "Адрес изменён, обновите список",
                }.get(res.status_code, "Ошибка GitHub API"),
                res.status_code if res.status_code >= 400 else 502,
            )
        result = res.json(), "next" in res.links
        if not query and res.headers.get("etag") and len(res.content) < 1500000:
            self.cache[key] = (res.headers["etag"], *result)
            if len(self.cache) > 80:
                self.cache.popitem(last=False)
        return result

    def pages(self, path, params=None, limit=100, field=None):
        for page in range(1, limit + 1):
            values, more = self.request(
                path, dict(params or {}, per_page=100, page=page)
            )
            yield from (values[field] if field else values)
            if not more:
                return
        if more:
            raise ProviderError("Достигнут лимит страниц, увеличьте его в настройках")

    def validate(self):
        return user(self.request("/user")[0])

    def repositories(self):
        return [
            info(x)
            for x in self.pages(
                "/user/repos",
                {
                    "affiliation": "owner,collaborator,organization_member",
                    "visibility": "all",
                },
            )
        ]

    def repository(self, ref):
        return info(
            self.request(
                "/repositories/" + ref if ref.isdecimal() else "/repos/" + slug(ref)
            )[0]
        )

    def document(self, repo, path, branch):
        if path and (
            not path.lower().endswith((".md", ".markdown"))
            or any(x in (".", "..", "") for x in path.split("/"))
        ):
            raise ProviderError("Недопустимый путь Markdown", 400)
        url = (
            "/repos/"
            + slug(repo["full_name"])
            + ("/contents/" + quote(path) if path else "/readme")
        )
        data = self.request(url, {"ref": branch})[0]
        if data.get("encoding") != "base64" or data.get("size", 0) > 512 * 1024:
            raise ProviderError("Документ больше 512 КиБ или формат не поддержан")
        return dict(
            id=branch + ":" + data["path"],
            title=data["path"],
            branch=branch,
            sha=data["sha"],
            body=base64.b64decode(data["content"]).decode("utf-8-sig", "replace"),
            url=data["html_url"],
        )

    def pull_details(self, repo, number, pages):
        root = "/repos/" + slug(repo["full_name"]) + "/"
        path = root + "pulls/" + str(int(number))
        data = self.request(path)[0]
        files = [
            dict(name=f["filename"], added=f["additions"], removed=f["deletions"])
            for f in self.pages(path + "/files", limit=pages)
        ]
        reviews = [
            dict(author=user(r.get("user")), state=r["state"], body=r.get("body") or "")
            for r in self.pages(path + "/reviews", limit=pages)
        ]
        sha = data["head"]["sha"]
        try:
            checks = [
                dict(name=c["name"], status=c["conclusion"] or c["status"])
                for c in self.pages(
                    root + "commits/" + quote(sha, safe="") + "/check-runs",
                    limit=pages,
                    field="check_runs",
                )
            ]
        except ProviderError as exc:
            if exc.status not in (403, 404):
                raise
            checks = None
        return dict(
            id=str(data["id"]),
            files=files,
            reviews=reviews,
            checks=checks,
            mergeable=data.get("mergeable"),
            sha=sha,
        )

    def fetch(self, repo, category, pages, branch):
        root = "/repos/" + slug(repo["full_name"]) + "/"
        if category == "readme":
            return [self.document(repo, "", branch)]
        if category == "docs":
            tree = self.request(
                root + "git/trees/" + quote(branch, safe=""), {"recursive": "1"}
            )[0]
            if tree.get("truncated"):
                raise ProviderError("Дерево слишком большое")
            return [
                dict(
                    id=branch + ":" + x["path"],
                    title=x["path"],
                    sha=x["sha"],
                    branch=branch,
                )
                for x in tree["tree"]
                if x["type"] == "blob"
                and x["path"].lower().endswith((".md", ".markdown"))
            ]
        if category == "projects":
            owner, name = repo["full_name"].split("/")
            query = """query($owner:String!,$name:String!){repository(owner:$owner,name:$name){
              projectsV2(first:10){nodes{id title url items(first:50){nodes{id content{... on Issue{number title url} ... on PullRequest{number title url}}
              fieldValues(first:15){nodes{... on ProjectV2ItemFieldSingleSelectValue{name field{... on ProjectV2SingleSelectField{name}}}
              ... on ProjectV2ItemFieldTextValue{text} ... on ProjectV2ItemFieldNumberValue{number} ... on ProjectV2ItemFieldDateValue{date} ... on ProjectV2ItemFieldIterationValue{title startDate}}}}}}}}}"""
            result = self.request(
                "/graphql",
                query={"query": query, "variables": {"owner": owner, "name": name}},
            )[0]
            if result.get("errors"):
                raise ProviderError("Projects недоступны", 403)
            return result["data"]["repository"]["projectsV2"]["nodes"]
        if category == "members":
            people = {}

            def add(person, role):
                if person:
                    people.setdefault(person["id"], dict(person, roles=[]))[
                        "roles"
                    ].append(role)

            add(repo.get("owner"), "Владелец")
            for endpoint in ("contributors", "collaborators"):
                try:
                    for x in self.pages(root + endpoint, limit=pages):
                        add(user(x), endpoint)
                except ProviderError as exc:
                    if endpoint != "collaborators" or exc.status not in (403, 404):
                        raise
                    if people:
                        next(iter(people.values()))["partial"] = (
                            "Нет доступа к collaborators"
                        )
            return list(people.values())
        params = (
            {"state": "all"} if category in ("issues", "pulls", "milestones") else {}
        )
        field = "workflow_runs" if category == "runs" else None
        if category in ("commits", "runs"):
            values = self.request(
                root + PATHS[category], {"per_page": min(100, 20 * pages)}
            )[0]
            values = values[field] if field else values
        else:
            values = self.pages(root + PATHS[category], params, pages)
        return [
            normalize(category, x)
            for x in values
            if not (category == "issues" and "pull_request" in x)
        ]
