import type { RecordItem as R } from "../model";
export const linked = (p: R, r: R) =>
  p.id !== r.id &&
  (r.project === p.id ||
    p.person === r.id ||
    p.links?.includes(r.id) ||
    r.link === p.id ||
    p.link === r.id ||
    !!(r.meta?.repository && p.links?.includes(r.meta.repository)));
export function moveAllowed(items: R[], r: R, folder: string) {
  const visited = new Set([r.id]);
  while (folder) {
    if (visited.has(folder)) return false;
    const f = items.find((x) => x.id === folder && x.type === "folders");
    if (!f) return false;
    visited.add(folder);
    folder = f.folder || "";
  }
  return true;
}
export function path(items: R[], r: R) {
  let current = r;
  const labels: string[] = [];
  const seen = new Set<string>();
  while (current.folder && !seen.has(current.folder)) {
    seen.add(current.folder);
    const parent = items.find((x) => x.id === current.folder);
    if (!parent) break;
    labels.unshift(parent.title);
    current = parent;
  }
  return ["Проекты", ...labels].join(" / ");
}
