import { useEffect, useState, useRef, useMemo } from "react";
import { requestAPI } from "../storage";
import { item, type RecordItem as R } from "../model";
export const kinds: Record<string, string> = {
  readme: "README",
  issues: "Issues",
  pulls: "Pull Requests",
  members: "Участники",
  branches: "Ветки",
  commits: "Коммиты",
  runs: "CI/CD",
  releases: "Релизы",
  labels: "Метки",
  milestones: "Milestones",
  comments: "Комментарии",
  projects: "GitHub Projects",
  docs: "Markdown",
};
export const defaults = [
  "readme",
  "issues",
  "labels",
  "milestones",
  "members",
  "pulls",
];
export type User = { id: string; login: string; avatar: string };
export type Repo = {
  id: string;
  full_name: string;
  name: string;
  owner: User;
  description: string;
  visibility: string;
  language: string;
  default_branch: string;
  updated_at: string;
  html_url: string;
  archived: boolean;
  topics: string[];
  permissions?: Record<string, boolean>;
  accounts: string[];
  settings: {
    auto?: boolean;
    categories?: string[];
    pages?: number;
    minutes?: number;
    branch?: string;
  };
  updated?: string;
  error?: string;
};
export type Row = {
  created_at?: string;
  state_reason?: string;
  items?: {
    nodes: {
      id: string;
      content?: { url: string; title: string; number: number };
      fieldValues: {
        nodes: {
          name?: string;
          field?: { name: string };
          date?: string;
          title?: string;
          text?: string;
          number?: number;
        }[];
      };
    }[];
  };
  files?: { name: string; added: number; removed: number }[];
  checks?: { name: string; status: string }[];
  reviews?: { author?: User; state: string; body: string }[];
  mergeable?: boolean | null;
  repo: string;
  kind: string;
  id: string;
  stale: boolean;
  title: string;
  body?: string;
  url?: string;
  state?: string;
  number?: number;
  labels?: string[];
  author?: User;
  assignees?: User[];
  reviewers?: User[];
  milestone?: string;
  login?: string;
  avatar?: string;
  roles?: string[];
  partial?: string;
  updated?: string;
  issue_url?: string;
  branch?: string;
  sha?: string;
  description?: string;
  head?: string;
  base?: string;
  conclusion?: string;
  head_branch?: string;
  status?: string;
  due_on?: string;
  assets?: string[];
  draft?: boolean;
  protected?: boolean;
  authorName?: string;
  branchAuthor?: string;
};
export const repoId = (id: string) => "github:repo:" + id;
export const rowId = (x: Row) => ["github", x.kind, x.repo, x.id].join(":");
export const identity = (u: User) => "github:user:" + u.id;
export type GitJob = {
  id: number;
  action: string;
  repo: string;
  source: "manual" | "auto";
  status: "queued" | "running" | "completed" | "failed";
  queued: string;
  started: string | null;
  finished: string | null;
};
type View = {
  accounts: (User & { connected: boolean; refreshed: string })[];
  repos: Repo[];
  rows: Row[];
  participants: Row[];
  latest: Record<string, {sha?: string | null; conclusion?: string | null}>;
  revision: string;
  events: { repo: string; stamp: string; message: string }[];
};
function project(local: R[], v: View) {
  const map = new Map(local.map((r) => [r.id, r]));
  const people = new Map(
    local.flatMap((p) => (p.identities || []).map((k) => [k, p.id] as const)),
  );
  const repos = new Map(v.repos.map((r) => [r.id, r.full_name]));
  const result = local.filter((r) => !r.id.startsWith("github:"));
  for (const r of v.repos) {
    const id = repoId(r.id);
    result.push({
      ...item("repos", ""),
      ...map.get(id),
      id,
      title: r.full_name,
      body: r.description || "",
      meta: {
        ...map.get(id)?.meta,
        provider: "GitHub",
        kind: "repository",
        repo: r.full_name,
      },
    });
  }
  for (const x of v.rows) {
    if (!["issues", "pulls", "readme", "document"].includes(x.kind)) continue;
    const id = rowId(x),
      issue = x.kind === "issues",
      done = ["closed", "merged"].includes(x.state || ""),
      prev = map.get(id);
    const ids = (x.assignees || [])
      .map((u) => people.get(identity(u)))
      .filter(Boolean);
    result.push({
      ...item(issue ? "tasks" : "repos", ""),
      date: "",
      ...prev,
      id,
      title: x.title,
      body: x.body || "",
      done,
      status: done ? "Готово" : "В очереди",
      person: prev?.person || ids[0] || "",
      meta: {
        ...prev?.meta,
        kind: x.kind,
        repository: repoId(x.repo),
        provider: "GitHub",
        repo: repos.get(x.repo) || "",
        search: [
          x.number,
          x.labels,
          x.author?.login,
          x.assignees?.map((u) => u.login),
          x.milestone,
        ].join(" "),
        milestone: x.milestone || "",
        number: String(x.number || ""),
        participants: ids.join(","),
        state: x.state || "",
        stale: x.stale ? "1" : "",
      },
    });
  }
  return result;
}
export function useGit(local: R[], notify: (m: string) => void) {
  const [view, set] = useState<View>({
      accounts: [],
      repos: [],
      rows: [],
      participants: [],
      latest: {},
      revision: "",
      events: [],
    }),
    [busy, B] = useState(0),
    [message, M] = useState(""),
    [online, O] = useState(false);
  const [jobs, setJobs] = useState<GitJob[]>([]);
  const [jobsOnline, setJobsOnline] = useState(false);
  const jobVersion = useRef(0);
  const pending = useRef(new Set<string>());
  async function refreshJobs() {
    const version = ++jobVersion.current;
    try {
      const res = await requestAPI("/api/git/jobs", { cache: "no-store" });
      if (!res.ok) throw Error();
      const value = await res.json();
      if (!Array.isArray(value.jobs)) throw Error();
      if (version === jobVersion.current) {
        setJobs(value.jobs);
        setJobsOnline(true);
      }
    } catch {
      if (version === jobVersion.current) setJobsOnline(false);
    }
  }
  const refreshVersion = useRef(0);
  const cacheRevision = useRef("");
  async function refresh() {
    const version = ++refreshVersion.current;
    try {
      const params = new URLSearchParams({scope: "workspace"});
      if (cacheRevision.current) params.set("since", cacheRevision.current);
      const res = await requestAPI("/api/git/view?" + params, { cache: "no-store" });
      if (!res.ok) throw Error();
      const v = await res.json();
      if (v.unchanged === true && v.revision === cacheRevision.current) {
        if (version === refreshVersion.current) O(true);
        return;
      }
      if (!Array.isArray(v.accounts) || !Array.isArray(v.rows) ||
          !Array.isArray(v.participants) || !v.latest || typeof v.revision !== "string") throw Error();
      if (version === refreshVersion.current) {
        cacheRevision.current = v.revision;
        set(v);
        O(true);
      }
    } catch {
      if (version === refreshVersion.current) O(false);
    }
  }
  useEffect(() => {
    void refresh();
    // Poll local cache only. The backend owns all automatic GitHub requests.
    const timer = setInterval(() => void refresh(), 15000);
    void refreshJobs();
    const jobTimer = setInterval(() => void refreshJobs(), 2000);
    return () => {
      clearInterval(timer); clearInterval(jobTimer);
      refreshVersion.current++; jobVersion.current++;
    };
  }, []);
  async function call(action: string, args: object) {
    const key = action === "sync" ? JSON.stringify(args) : "";
    if (key && pending.current.has(key)) return;
    if (key) pending.current.add(key);
    B((n) => n + 1);
    try {
      const res = await requestAPI("/api/git/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Studio": "1" },
        redirect: "error",
        body: JSON.stringify(args),
      });
      const data = await res.json();
      if (!res.ok)
        throw Error(
          typeof data.detail === "string" ? data.detail : "Ошибка API",
        );
      await refresh();
      M(data.message);
      notify("GitHub · " + data.message);
      return data as { repo?: Repo; message: string };
    } catch (e) {
      const msg = e instanceof Error ? e.message : "API недоступен";
      M(msg);
      notify("GitHub · " + msg);
    } finally {
      pending.current.delete(key);
      B((n) => n - 1);
      void refreshJobs();
    }
  }
  function sync(id: string, categories?: string[], auto?: boolean) {
    const repo = id.replace(/^github:repo:/, "");
    return call("sync", { repo, categories, auto });
  }
  const data = useMemo(() => project(local, view), [local, view]);
  return { ...view, data, busy, message, online, call, sync, jobs, jobsOnline };
}
