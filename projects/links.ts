import type { RecordItem as R } from "../contracts/workspace";
import { canMoveToFolder } from "../domain/records";
export { linked } from "../domain/records";
export function moveAllowed(items: R[], r: R, folder: string) {
  return canMoveToFolder(items, r.id, folder);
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
