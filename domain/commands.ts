import type { RecordItem as R } from "../contracts/workspace";

export type RecordChanges = Partial<R>;
export type UpdateError = "empty-title" | "external-readonly" | "cyclic-link" | "unfinished-dependency";

/** Domain commands operate on snapshots, without React, dialogs or storage. */
export function prepareTask(record: R): R | null {
  const title = record.title.trim();
  return record.type === "tasks" && title ? { ...record, title } : null;
}

export function insertRecord(records: R[], record: R): R[] {
  return records.some((r) => r.id === record.id) ? records : [record, ...records];
}

export function validateUpdate(
  record: R, changes: RecordChanges, records: readonly R[],
): UpdateError | null {
  if (record.type === "tasks" && changes.title !== undefined && !changes.title.trim())
    return "empty-title";
  if (record.id.startsWith("github:") &&
      ["title", "body", "done", "status", "repeat"].some((key) => key in changes))
    return "external-readonly";
  const byId = new Map(records.map((r) => [r.id, r]));
  for (const key of ["parent", "depends"] as const) {
    let current = changes[key];
    const seen = new Set([record.id]);
    while (current) {
      if (seen.has(current)) return "cyclic-link";
      seen.add(current);
      current = byId.get(current)?.[key];
    }
  }
  const dependency = changes.depends ?? record.depends;
  if (changes.done && dependency && byId.get(dependency)?.done === false)
    return "unfinished-dependency";
  return null;
}

export function normalizeChanges(changes: RecordChanges): RecordChanges {
  if (changes.done !== undefined && !changes.status)
    return { ...changes, status: changes.done ? "Готово" : "В очереди" };
  return { ...changes };
}

export type UpdateContext = {
  now: Date;
  nextId: () => string;
  advance: (date: string, repeat: string) => string;
  externalRecord: (type: string) => R;
};

/** Apply a previously validated edit to the latest local snapshot.
 * External views are never copied into local storage; only personal fields
 * are written to the compatibility overlay.
 */
export function applyRecordUpdate(
  records: R[], record: R, requested: RecordChanges, context: UpdateContext,
): R[] {
  // Enforce the external boundary even for non-UI callers.
  if (record.id.startsWith("github:") &&
      ["title", "body", "done", "status", "repeat"].some((key) => key in requested))
    return records;
  const changes = normalizeChanges(requested);
  const external = record.id.startsWith("github:");
  let existing = records.find((r) => r.id === record.id);
  if (!existing && external) {
    existing = { ...context.externalRecord(record.type), id: record.id, date: "" };
    records = [...records, existing];
  }
  if (!existing) return records;
  const entry = context.now.toLocaleString("ru") + " · " + Object.keys(changes).join(", ");
  const updated: R = {
    ...existing, ...changes,
    meta: { ...(changes.meta || existing.meta), modified: context.now.toISOString() },
    demo: false,
    history: [entry, ...(existing.history || []).filter((x) => x !== entry)].slice(0, 40),
  };
  const next = records.map((r) => r.id === record.id ? updated : r);
  // A repeated completion must not spawn another occurrence from stale UI state.
  if (changes.done && !existing.done && updated.repeat && updated.date && updated.type === "tasks" && !external) {
    next.unshift({
      ...updated,
      id: context.nextId(),
      date: context.advance(updated.date, updated.repeat),
      alarm: updated.alarm
        ? context.advance(updated.alarm.slice(0, 10), updated.repeat) + updated.alarm.slice(10)
        : "",
      done: false,
      fired: undefined,
      status: "В очереди",
      demo: false,
    });
  }
  return next;
}

/** Removing a folder reparents children; all other linked objects survive. */
export function removeRecord(records: R[], id: string): R[] {
  if (id.startsWith("github:")) return records;
  const removed = records.find((r) => r.id === id);
  if (!removed) return records;
  const references = ["project", "parent", "depends", "person", "link"] as const;
  return records.filter((r) => r.id !== id).map((r) => {
    const patch: RecordChanges = {};
    if (r.folder === id) patch.folder = removed.folder || "";
    if (r.links?.includes(id)) patch.links = r.links.filter((x) => x !== id);
    for (const key of references) if (r[key] === id) patch[key] = "";
    return Object.keys(patch).length ? { ...r, ...patch } : r;
  });
}
