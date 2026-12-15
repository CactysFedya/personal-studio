import { useEffect, useState } from "react";
import { requestAPI } from "../storage";
import type { Row } from "./store";

export type CachePage = { rows: Row[]; next: string | null };
export const CACHE_PAGE_SIZE = 100;

export function useCachePage(repo: string, kind: string, q: string, state: string, revision: string, filters: {uid?: string; issue?: number; enabled?: boolean} = {}) {
  const {uid, issue, enabled = true} = filters;
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const after = cursors[cursors.length - 1];
  const [page, setPage] = useState<CachePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    if (!enabled) { setPage(null); setLoading(false); setError(""); return; }
    setLoading(true);
    setError("");
    setPage(null);
    const params = new URLSearchParams({ repo, kind, limit: String(CACHE_PAGE_SIZE), q, state });
    if (after !== null) params.set("after", after);
    if (uid !== undefined) params.set("uid", uid);
    if (issue !== undefined) params.set("issue", String(issue));
    async function read() {
      try {
        const response = await requestAPI("/api/git/rows?" + params, { cache: "no-store" });
        if (!response.ok) throw Error();
        const result: CachePage = await response.json();
        if (!Array.isArray(result.rows) || !(result.next === null || typeof result.next === "string")) throw Error();
        if (!cancelled) setPage(result);
      } catch {
        if (!cancelled) setError("Не удалось прочитать локальный кеш");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void read();
    return () => { cancelled = true; };
  }, [repo, kind, q, state, after, revision, uid, issue, enabled]);
  return {
    page, loading, error, number: cursors.length,
    previous: () => setCursors((old) => old.length > 1 ? old.slice(0, -1) : old),
    next: () => { if (!loading && page?.next != null) setCursors((old) => [...old, page.next]); },
  };
}
