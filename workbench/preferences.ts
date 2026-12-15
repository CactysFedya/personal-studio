import { useEffect, useState } from "react";
import { modules, day } from "../model";
import { read, saved } from "./preferences-storage";

export function usePreferences() {
  const [prefs, setPrefs] = saved<Record<string, string>>("preferences", {}),
    [widgets, setWidgets] = saved<string[]>("daySections", ["tasks", "calendar", "attention", "mail", "projects"]),
    [demo, setDemo] = saved("demo", true),
    [mode, setMode] = saved("theme", read("light", true) ? "light" : "dark"),
    [customTheme, setCustom] = saved<Record<string, string>>("tokens", {}),
    [system, setSystem] = useState(matchMedia("(prefers-color-scheme: light)").matches),
    [order, reorder] = saved("modules", modules.map((x) => x.id)),
    [pins, pin] = saved<string[]>("pins", []),
    [left, L] = saved("left", 250),
    [right, B] = saved("right", 0),
    [bottom, D] = saved("bottom", 0),
    [hidden, hide] = saved<string[]>("hidden", []),
    [filters, setFilters] = saved<Record<string, string>>("filters", {}),
    [off, hideCalendar] = saved<string[]>("calHidden", []),
    [focus, focusDay] = saved("calDate", day()),
    [presets, save] = saved<Record<string, { filter: string; project: string; q: string; sort: string }>>("tasksFilters", {}),
    [profiles, setProfiles] = saved<Record<string, string>>("profiles", {});
  const pref = (name: string, value: string) => setPrefs((old) => ({ ...old, [name]: value }));
  const filter = (key: string, value: string) => setFilters((old) => ({ ...old, [key]: value }));
  const light = mode === "system" ? system : mode === "light";
  function theme(l: boolean) {
    setMode(l ? "light" : "dark");
    setCustom({});
  }
  useEffect(() => {
    if (localStorage.getItem("moduleVersion") !== "3") {
      reorder((prev) => Array.from(new Set([...prev, "ideas", "documents", "mail", "repos"])));
      localStorage.setItem("moduleVersion", "3");
    }
  }, []);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: light)");
    media.onchange = () => setSystem(media.matches);
    return () => { media.onchange = null; };
  }, []);
  return {
    prefs, pref, widgets, setWidgets, demo, setDemo, mode, setMode,
    customTheme, setCustom, light, theme, order, reorder, pins, pin,
    left, L, right, B, bottom, D, hidden, hide, filters, filter,
    off, hideCalendar, focus, focusDay, presets, save, profiles, setProfiles,
  };
}
