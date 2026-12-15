import { useGit } from "../integrations/store";
import { useConversation } from "../modules/assistant";
import { createContext, useState, useRef, useEffect, useContext } from "react";
import type { DockviewApi } from "dockview-react";
import { modules, pages, item, day, type RecordItem as R } from "../model";
import { useRecords } from "../storage";
import { advance } from "../modules/dates";
const read = <T>(key: string, fallback: T): T =>
  JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
export function saved<T>(key: string, initial: T) {
  const [v, set] = useState(() => read(key, initial));
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      alert("Ошибка сохранения " + key);
    }
  }, [v]);
  return [v, set] as const;
}
export const Store = createContext<ReturnType<typeof controller>>(null!);
export const useStudio = () => useContext(Store);
export function controller() {
  const conversation = useConversation();
  const [projectDraft, composeProject] = useState<R | null>(null);
  const [pending, draft] = useState<R | null>(null),
    [recent, visit] = saved<string[]>("recent", []),
    [prefs, setPrefs] = saved<Record<string, string>>("preferences", {}),
    [widgets, setWidgets] = saved<string[]>("daySections", [
      "tasks",
      "calendar",
      "attention",
      "mail",
      "projects",
    ]);
  const pref = (name: string, value: string) =>
    setPrefs((old) => ({ ...old, [name]: value }));
  const [demo, setDemo] = saved("demo", true),
    [local, setData, status, dirty] = useRecords(demo),
    git = useGit(local, notify),
    data = git.data,
    [mode, setMode] = saved("theme", read("light", true) ? "light" : "dark"),
    [customTheme, setCustom] = saved<Record<string, string>>("tokens", {}),
    [system, S] = useState(matchMedia("(prefers-color-scheme: light)").matches),
    [order, reorder] = saved(
      "modules",
      modules.map((x) => x.id),
    ),
    [pins, pin] = saved<string[]>("pins", []),
    [logs, log] = saved<string[]>("history", []),
    [left, L] = saved("left", 250),
    [right, B] = saved("right", 0),
    [bottom, D] = saved("bottom", 0),
    [hidden, hide] = saved<string[]>("hidden", []);
  useEffect(() => {
    if (localStorage.getItem("moduleVersion") !== "3") {
      reorder((prev) =>
        Array.from(new Set([...prev, "ideas", "documents", "mail", "repos"])),
      );
      localStorage.setItem("moduleVersion", "3");
    }
  }, []);
  const [filters, setFilters] = saved<Record<string, string>>("filters", {}),
    [selected, select] = saved<Record<string, string>>("selection", {}),
    [peek, preview] = useState(""),
    [properties, showProps] = useState(""),
    [assistant, chat] = useState(false),
    [unread, count] = saved("unread", 0),
    [closed, remember] = saved<string[]>("closed", []),
    [tabIds, setTabs] = useState<string[]>([]),
    [off, hideCalendar] = saved<string[]>("calHidden", []),
    [focus, focusDay] = saved("calDate", day()),
    [presets, save] = saved<
      Record<
        string,
        { filter: string; project: string; q: string; sort: string }
      >
    >("tasksFilters", {});
  function filter(key: string, value: string) {
    setFilters((f) => ({ ...f, [key]: value }));
  }
  const light = mode === "system" ? system : mode === "light";
  function theme(l: boolean) {
    setMode(l ? "light" : "dark");
    setCustom({});
  }
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: light)");
    media.onchange = () => S(media.matches);
    return () => {
      media.onchange = null;
    };
  }, []);
  const [profiles, setProfiles] = saved<Record<string, string>>("profiles", {});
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
  function notify(text: string) {
    if (text.startsWith("Напоминание")) count((n) => n + 1);

    log((l) =>
      [new Date().toLocaleTimeString("ru") + "  " + text, ...l].slice(0, 100),
    );
  }
  function createTask(r: R, expand = false) {
    const name = r.title.trim();
    if (!name || r.type !== "tasks") return;
    const record = { ...r, title: name };
    setData((d) => (d.some((x) => x.id === record.id) ? d : [record, ...d]));
    draft(null);
    notify("Создание • " + name);
    if (expand) {
      open(r.id, false, name);
      inspect(r.id, r.id);
    }
  }
  function add(
    type: string,
    project = "",
    date?: string,
    extra: Partial<R> = {},
  ) {
    const r = item(type, "", project);
    if (type === "reminders") {
      const future = new Date(Date.now() + 3600000);
      r.time = future.toTimeString().slice(0, 5);
      r.date = future.toLocaleDateString("sv-SE");
    }
    if (date !== undefined) r.date = date;
    Object.assign(r, extra);
    if (type === "projects" || type === "folders") {
      composeProject(r);
      return;
    }
    if (type === "tasks") {
      draft(r);
      return;
    }
    setData((d) => [r, ...d]);
    if (type !== "notes") inspect(r.id, r.id);
    open(r.id, false, r.title || "Без названия");
    notify("Создание • " + title(type));
  }
  function update(r: R, changes: Partial<R>) {
    if (
      r.type === "tasks" &&
      changes.title !== undefined &&
      !changes.title.trim()
    )
      return;
    if (
      r.id.startsWith("github:") &&
      ["title", "body", "done", "status", "repeat"].some((k) => k in changes)
    )
      return alert("Поля GitHub доступны только для чтения");
    if (peek === r.id) preview("");
    if (changes.parent || changes.depends) {
      const key = changes.parent ? "parent" : "depends";
      let current = changes[key];
      const seen = new Set([r.id]);
      while (current) {
        if (seen.has(current)) {
          alert("Циклическая связь");
          return;
        }
        seen.add(current);
        current = get(current)?.[key];
      }
    }
    if (changes.done && r.depends && get(r.depends)?.done === false) {
      alert("Сначала завершите зависимую задачу");
      return;
    }
    if (changes.done !== undefined && !changes.status)
      changes.status = changes.done ? "Готово" : "В очереди";
    const entry =
      new Date().toLocaleString("ru") + " · " + Object.keys(changes).join(", ");
    setData((d) => {
      if (r.id.startsWith("github:") && !d.some((x) => x.id === r.id))
        d = [...d, { ...item(r.type, ""), id: r.id, date: "" }];
      const next = d.map((e) =>
        e.id === r.id
          ? {
              ...e,
              ...changes,
              meta: {
                ...(changes.meta || e.meta),
                modified: new Date().toISOString(),
              },
              demo: false,
              history: [
                entry,
                ...(e.history || []).filter((x) => x !== entry),
              ].slice(0, 40),
            }
          : e,
      );
      if (changes.done && !r.done && r.repeat && r.date && r.type === "tasks")
        next.unshift({
          ...r,
          id: crypto.randomUUID(),
          date: advance(r.date, r.repeat),
          alarm: r.alarm
            ? advance(r.alarm.slice(0, 10), r.repeat) + r.alarm.slice(10)
            : "",
          status: "В очереди",
          demo: false,
        });
      return next;
    });
    if (changes.title !== undefined)
      ref.current
        ?.getPanel(r.id)
        ?.api.setTitle(changes.title || "Без названия");
    if (changes.done !== undefined)
      notify((changes.done ? "Завершено • " : "Возвращено • ") + r.title);
  }
  function remove(id: string) {
    if (id.startsWith("github:"))
      return alert("Удаление внешних объектов недоступно");
    const rec = get(id);
    const folder = rec?.type === "folders";
    if (
      !confirm(
        "Удалить «" +
          title(id) +
          "»?" +
          (folder
            ? " Содержимое будет перемещено на уровень выше. Проекты и задачи останутся."
            : " Связанные объекты останутся."),
      )
    )
      return;
    ref.current?.getPanel(id)?.api.close();
    setData((d) =>
      d
        .filter((r) => r.id !== id)
        .map((r) => ({
          ...r,
          ...(r.folder === id ? { folder: rec?.folder || "" } : {}),
          ...(r.links?.includes(id)
            ? { links: r.links.filter((x) => x !== id) }
            : {}),
          ...Object.fromEntries(
            ["project", "parent", "depends", "person", "link"]
              .filter((k) => r[k as keyof R] === id)
              .map((k) => [k, ""]),
          ),
        })),
    );
    notify("Удалено • " + title(id));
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
  const commands: Record<string, () => void> = {
    "Проводник объектов": () => open("explorer"),
    Избранное: () => open("stars"),
    "Вернуть закрытую вкладку": restore,
    "Открытые вкладки": () => palette("tabs"),
    Ассистент: () => open("assistant"),
    "Сменить тему": () => theme(!light),
    "Разделить редактор": split,
    Проводник: () => L(left ? 0 : 250),
    Свойства: () => {
      chat(false);
      B(assistant ? right || 286 : right ? 0 : 286);
    },
    Уведомления: () => D(bottom ? 0 : 155),
  };
  commands["Сохранить раскладку"] = () => {
    const name = prompt("Название раскладки")?.trim();
    if (name)
      setProfiles({
        ...profiles,
        [name]: JSON.stringify({
          dock: ref.current!.toJSON(),
          left,
          right,
          bottom,
          order,
        }),
      });
  };
  for (const [name, value] of Object.entries(profiles))
    commands["Раскладка • " + name] = () => {
      const config = JSON.parse(value);
      const layout = config.dock || config;
      if (Object.keys(layout.panels).some((id) => !get(id) && !page(id)))
        return alert("В раскладке есть удалённые записи");
      if (config.dock) {
        L(config.left);
        B(config.right);
        D(config.bottom);
        reorder(config.order);
      }
      ref.current!.fromJSON(layout);
    };
  for (const m of modules) {
    if (m.singular) commands["Создать " + m.singular] = () => add(m.id);
    Object.assign(commands, m.commands);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (pending || projectDraft) return;
      if (e.key === "Escape") {
        showProps("");
        M("");
        C(null);
        return;
      }
      if (!e.ctrlKey && !e.metaKey) return;
      let k = e.code.replace(/^(Key|Digit)/, "").toLowerCase();
      const m = pages.find((x) => x.key === (e.key === "," ? "," : k));
      const run: Record<string, () => void> = {
        ...(e.shiftKey ? { t: restore } : {}),
        p: () => palette(e.shiftKey ? "commands" : "search"),
        k: () => palette("search"),
        b: commands.Проводник,
        j: commands.Уведомления,
        backslash: split,
        enter: () => add("tasks"),
      };
      if (m || run[k]) {
        e.preventDefault();
        if (m) open(m.id);
        else run[k]();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function ready({ api }: { api: DockviewApi }) {
    ref.current = api;
    api.onDidActivePanelChange((p) => {
      A(p?.id || "");
      if (p && !page(p.id))
        visit((prev) => [p.id, ...prev.filter((x) => x !== p.id)].slice(0, 12));
      showProps("");
      chat(false);
    });
    api.onDidRemovePanel((p) =>
      remember((list) =>
        [p.id, ...list.filter((x) => x !== p.id)].slice(0, 20),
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
    if (!api.panels.length) {
      if (
        layout &&
        !Object.keys(layout.panels || {}).length &&
        prefs.restore !== "off"
      )
        A("");
      else open("home");
    }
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
    conversation,
    dirty,
    projectDraft,
    composeProject,
    pending,
    draft,
    createTask,
    recent,
    prefs,
    pref,
    widgets,
    setWidgets,
    data,
    git,
    local,
    filters,
    filter,
    selected,
    select,
    peek,
    preview,
    browse,
    properties,
    showProps,
    assistant,
    chat,
    unread,
    count,
    closed,
    restore,
    tabIds,
    off,
    hideCalendar,
    focus,
    focusDay,
    presets,
    save,
    owner,
    target,
    inspect,
    navigate,
    log,
    status,
    setData,
    demo,
    setDemo,
    light,
    mode,
    setMode,
    customTheme,
    setCustom,
    order,
    reorder,
    theme,
    pins,
    pin,
    logs,
    notify,
    left,
    L,
    right,
    B,
    bottom,
    D,
    active,
    menu,
    M,
    query,
    Q,
    context,
    C,
    get,
    page,
    title,
    open,
    add,
    update,
    remove,
    palette,
    commands,
    ready,
    split,
    ref,
    hidden,
    hide,
  };
}
