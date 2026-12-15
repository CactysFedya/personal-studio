import type { RecordItem } from "./contracts/workspace";

export type WorkspaceChanges = {
  upserts: RecordItem[];
  deletes: string[];
  order?: string[];
  demo: boolean;
};

// Use the last acknowledged server state, not the previous React render.
export function workspaceDelta(
  previous: RecordItem[],
  next: RecordItem[],
  demo: boolean,
): WorkspaceChanges {
  const before = new Map(previous.map((r) => [r.id, r]));
  const after = new Set(next.map((r) => r.id));
  const upserts = next.filter(
    (r) => !before.has(r.id) || JSON.stringify(before.get(r.id)) !== JSON.stringify(r),
  );
  const deletes = previous.filter((r) => !after.has(r.id)).map((r) => r.id);
  const implicit = previous.filter((r) => after.has(r.id)).map((r) => r.id);
  implicit.push(...next.filter((r) => !before.has(r.id)).map((r) => r.id));
  const actual = next.map((r) => r.id);
  const order = actual.every((id, i) => implicit[i] === id) ? undefined : actual;
  return { upserts, deletes, ...(order ? { order } : {}), demo };
}
