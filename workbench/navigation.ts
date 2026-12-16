import { useState, useRef } from "react";
import type { DockviewApi } from "dockview-react";
import { pages, type RecordItem as R } from "../model";
import { read, saved } from "./preferences-storage";
import type { usePreferences } from "./preferences";
import { prependUnique, initialWorkspace } from "./policies";

export function useNavigation(
  data: R[],
  settings: ReturnType<typeof usePreferences>,
  update: (r: R, changes: Partial<R>) => void,
) {
  const { prefs, pins, right, B, filter } = settings;
  const [recent, visit] = saved<string[]>("recent", []),
    [selected, select] = saved<Record<string, string>>("selection", {}),
    [peek, preview] = useState(""),
    [properties, showProps] = useState(""),
    [assistant, chat] = useState(false),
    [closed, remember] = saved<string[]>("closed", []),
    [tabIds, setTabs] = useState<string[]>([]);
  const [active, A] = useState("home"),
    [menu, M] = useState(""),
    [query, Q] = useState(""),
    [context, C] = useState<[number, number, string] | null>(null);
  const ref = useRef<DockviewApi | null>(null);
  const get = (id: string) => data.find((r) => r.id === id);
  const page = (id: string) => pages.find((m) => m.id === id);
  const title = (id: string) =>
    get(id)?.title || page(id)?.title || "Без названия";
  function open(id: string, split = false, label = title(id)) {
    const rec = get(id);
    if (
      rec?.type === "mail" &&
      rec.status === "Все входящие" &&
      rec.meta?.read !== "1"
    )
      update(rec, { meta: { ...rec.meta, read: "1" } });
    if (id === "today" || id === "inbox") {
      filter("tasks", id === "today" ? "Сегодня" : "Входящие");
      id = "tasks";
      label = title(id);
    }
    if (id === peek) preview("");
    if (id === "assistant") chat(false);
    const api = ref.current!;
    const old = api.getPanel(id);
    if (old) {
      if (
        split &&
        api.activeGroup &&
        old.group === api.activeGroup &&
        old.group.panels.length > 1
      )
        old.api.moveTo({ group: api.activeGroup, position: "right" });
      old.api.setActive();
      return;
    }
    api.addPanel({
      id,
      component: "editor",
      tabComponent: "tab",
      title: label,
      position:
        split && api.activePanel
          ? { referencePanel: api.activePanel, direction: "right" }
          : undefined,
    });
  }
  const owner =
    get(active)?.type === "folders" ? "projects" : get(active)?.type || active;
  const target = get(active) || get(selected[active]);
  function inspect(id: string, source = active) {
    select((prev) => ({ ...prev, [source]: id }));
    chat(false);
    B(right || 286);
  }
  function browse(id: string) {
    if (prefs.preview === "off") return open(id);
    if (peek && peek !== id && !pins.includes(peek))
      ref.current?.getPanel(peek)?.api.close();
    const exists = ref.current?.getPanel(id);
    open(id);
    if (!exists || peek === id) preview(id);
  }
  function navigate(type: string, value: string) {
    filter(type, value);
    select((prev) => ({ ...prev, [type]: "" }));
    open(type);
  }
  function restore() {
    const id = closed.find((x) => get(x) || page(x));
    if (id) {
      open(id);
      remember((l) => l.filter((x) => x !== id));
    }
  }
  function palette(mode: string) {
    M(mode);
    Q("");
  }
  function split() {
    let other = ref.current?.panels.find(
      (p) => p.id !== active && p.group === ref.current?.activeGroup,
    );
    open(other?.id ?? (active === "notes" ? "tasks" : "notes"), true);
  }
  function ready({ api }: { api: DockviewApi }) {
    ref.current = api;
    api.onDidActivePanelChange((p) => {
      A(p?.id || "");
      if (p && !page(p.id))
        visit((prev) => prependUnique(prev, p.id, 12));
      showProps("");
      chat(false);
    });
    api.onDidRemovePanel((p) =>
      remember((list) =>
        prependUnique(list, p.id, 20),
      ),
    );
    function sync() {
      setTabs(api.panels.map((x) => x.id));
      localStorage.setItem("layout", JSON.stringify(api.toJSON()));
    }
    const layout = read<ReturnType<DockviewApi["toJSON"]> | null>(
      "layout",
      null,
    );
    try {
      if (
        layout &&
        prefs.restore !== "off" &&
        Object.keys(layout.panels).length
      )
        api.fromJSON(layout);
    } catch (err) {
      console.error(err);
      api.clear();
    }
    const initial = initialWorkspace(
      api.panels.length > 0,
      layout ? Object.keys(layout.panels || {}).length : null,
      prefs.restore !== "off",
    );
    if (initial === "welcome") A("");
    if (initial === "home") open("home");
    for (const panel of [...api.panels])
      if (["today", "inbox"].includes(panel.id)) {
        const id = panel.id;
        panel.api.close();
        open(id);
      }
    sync();
    api.onDidLayoutChange(sync);
  }
  return {
    recent, selected, select, peek, preview, properties, showProps,
    assistant, chat, closed, restore, tabIds, owner, target,
    inspect, browse, navigate, active, menu, M, query, Q, context, C,
    get, page, title, open, palette, split, ready, ref,
  };
}
