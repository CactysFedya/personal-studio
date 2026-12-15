/** Small deterministic policies shared by workbench adapters. */
export function prependUnique(list: readonly string[], id: string, limit: number): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, limit);
}

export function appendNotification(list: readonly string[], text: string, time: string): string[] {
  return [time + "  " + text, ...list].slice(0, 100);
}

export function countsAsUnread(text: string): boolean {
  return text.startsWith("Напоминание");
}

export function shortcutCode(code: string, key: string): string {
  return key === "," ? "," : code.replace(/^(Key|Digit)/, "").toLowerCase();
}

export function initialWorkspace(hasPanels: boolean, savedPanelCount: number | null, restore: boolean): "existing" | "welcome" | "home" {
  if (hasPanels) return "existing";
  return restore && savedPanelCount === 0 ? "welcome" : "home";
}
