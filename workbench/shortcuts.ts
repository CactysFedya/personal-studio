import { useEffect } from "react";
import { pages } from "../model";
import { shortcutCode } from "./policies";

type ShortcutOptions = {
  blocked: boolean;
  escape: () => void;
  open: (id: string) => void;
  restore: () => void;
  palette: (mode: string) => void;
  toggleExplorer: () => void;
  toggleNotifications: () => void;
  split: () => void;
  createTask: () => void;
};

export function useShortcuts(options: ShortcutOptions) {
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (options.blocked) return;
      if (e.key === "Escape") {
        options.escape();
        return;
      }
      if (!e.ctrlKey && !e.metaKey) return;
      const k = shortcutCode(e.code, e.key);
      const m = pages.find((x) => x.key === k);
      const run: Record<string, () => void> = {
        ...(e.shiftKey ? { t: options.restore } : {}),
        p: () => options.palette(e.shiftKey ? "commands" : "search"),
        k: () => options.palette("search"),
        b: options.toggleExplorer,
        j: options.toggleNotifications,
        backslash: options.split,
        enter: options.createTask,
      };
      if (m || run[k]) {
        e.preventDefault();
        if (m) options.open(m.id);
        else run[k]();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
}
