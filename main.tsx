import React, {
  useState,
  useEffect,
  useRef,
  createContext,
  useContext,
} from "react";
import { createRoot } from "react-dom/client";
import {
  DockviewReact,
  type DockviewApi,
  type IDockviewPanelProps,
  type IDockviewPanelHeaderProps,
} from "dockview-react";
import "dockview-react/dist/styles/dockview.css";
import {
  Search,
  PanelLeft,
  PanelRight,
  PanelBottom,
  Columns2,
  Plus,
  X,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Settings,
  Bell,
  Check,
  Pin,
  Sun,
  Moon,
  Folder,
  FolderOpen,
  FileText,
  Clock,
  Flag,
  Layers,
  Ellipsis,
  CheckCircle2,
  CalendarDays,
  History,
  SlidersHorizontal,
  Star,
  Trash2,
  ArrowRight,
  Command,
  Database,
  SquareCheckBig,
  Info,
  Circle,
  SquarePen,
} from "lucide-react";
import {
  modules,
  pages,
  item,
  seed,
  colors,
  day,
  type RecordItem as R,
} from "./model";
import "@fontsource-variable/roboto";
import "@fontsource-variable/roboto-mono";
import "./style.css";
import "./arctic.css";
import {
  Kit,
  ProgressBar,
  ContextMenu,
  CommandPalette,
  Dropdown,
  TreeView,
  Inspector,
} from "./ui";
import {
  Agenda,
  Planner,
  Fields,
  Alarms,
  ThemeSettings,
  occurs,
  advance,
} from "./planner";
import { requestAPI, hydrate, useRecords } from "./storage";
import {
  AlarmClock,
  CalendarClock,
  ListTodo,
  TriangleAlert,
} from "lucide-react";
const read = <T,>(key: string, fallback: T): T =>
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
const panel = { editor: Editor },
  tabs = { tab: Tab };
const Store = createContext<ReturnType<typeof controller>>(null!);
export const useStudio = () => useContext(Store);
const fmt = (
  date: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" },
) => new Date(date + "T12:00").toLocaleDateString("ru", options);
function controller() {
  const [data, setData, status] = useRecords(),
    [demo, setDemo] = saved("demo", true),
    [mode, setMode] = saved("theme", read("light", true) ? "light" : "dark"),
    [customTheme, setCustom] = saved<Record<string, string>>("tokens", {}),
    [system, S] = useState(matchMedia("(prefers-color-scheme: light)").matches),
    [order, reorder] = saved(
      "modules",
      modules.map((x) => x.id),
    ),
    [pins, pin] = saved<string[]>("pins", []),
    [logs, log] = saved<string[]>("history", []),
    [left, L] = saved("left", 240),
    [right, B] = saved("right", 0),
    [bottom, D] = saved("bottom", 0),
    [hidden, hide] = saved<string[]>("hidden", []);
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
  function notify(text: string) {
    log((l) =>
      [new Date().toLocaleTimeString("ru") + "  " + text, ...l].slice(0, 100),
    );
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
    setData((d) => [r, ...d]);
    open(r.id, false, r.title || "Без названия");
    notify("Создание • " + title(type));
  }
  function update(r: R, changes: Partial<R>) {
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
      const next = d.map((e) =>
        e.id === r.id
          ? {
              ...e,
              ...changes,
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
    if (!confirm("Удалить «" + title(id) + "»?")) return;
    ref.current?.getPanel(id)?.api.close();
    setData((d) =>
      d
        .filter((r) => r.id !== id)
        .map((r) => ({
          ...r,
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
    "Сменить тему": () => theme(!light),
    "Разделить редактор": split,
    Проводник: () => L(left ? 0 : 240),
    Свойства: () => B(right ? 0 : 280),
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
      if (e.key === "Escape") {
        M("");
        C(null);
        return;
      }
      if (!e.ctrlKey && !e.metaKey) return;
      let k = e.code.replace(/^(Key|Digit)/, "").toLowerCase();
      const m = pages.find((x) => x.key === (e.key === "," ? "," : k));
      const run: Record<string, () => void> = {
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
    api.onDidActivePanelChange((p) => A(p?.id || ""));
    const layout = read<ReturnType<DockviewApi["toJSON"]> | null>(
      "layout",
      null,
    );
    try {
      if (layout) api.fromJSON(layout);
    } catch (err) {
      console.error(err);
      api.clear();
    }
    if (!api.panels.length) {
      open("tasks");
      open("calendar");
      open("home");
      api.getPanel("home")?.api.moveTo({ group: api.activeGroup!, index: 0 });
    }
    api.onDidLayoutChange(() =>
      localStorage.setItem("layout", JSON.stringify(api.toJSON())),
    );
  }
  return {
    data,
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
function Icon({ id }: { id: string }) {
  const s = useStudio(),
    r = s.get(id),
    I = s.page(r?.type || id)?.icon || FileText;
  return <I style={{ color: r?.type === "projects" ? r.color : undefined }} />;
}
function popup(
  e: React.MouseEvent,
  id: string,
  s: ReturnType<typeof controller>,
) {
  e.preventDefault();
  s.C([
    Math.min(innerWidth - 220, e.clientX),
    Math.min(innerHeight - 230, e.clientY),
    id,
  ]);
}
function Tab({ api }: IDockviewPanelHeaderProps) {
  const s = useStudio(),
    id = api.id;
  return (
    <div className="tab" onContextMenu={(e) => popup(e, id, s)}>
      <Icon id={id} />
      <span>{s.title(id)}</span>
      <button
        onClick={(e) => {
          e.stopPropagation();
          s.pins.includes(id)
            ? s.pin(s.pins.filter((x) => x !== id))
            : api.close();
        }}
      >
        {s.pins.includes(id) ? <Pin /> : <X />}
      </button>
    </div>
  );
}
function Tree({
  label,
  ids,
  create,
}: {
  label: string;
  ids: string[];
  create?: string;
}) {
  const s = useStudio(),
    [show, toggle] = saved(label, true);
  return (
    <section>
      <div className="treeHead">
        <button onClick={() => toggle(!show)}>
          {show ? <ChevronDown /> : <ChevronRight />}
          {label}
        </button>
        {create && (
          <button title="Добавить" onClick={() => s.add(create)}>
            <Plus />
          </button>
        )}
      </div>
      {show && (
        <TreeView
          items={ids.map((id) => ({ id, parent: s.get(id)?.parent }))}
          render={({ id }, depth) => {
            const r = s.get(id),
              count = s.data.filter(
                (t) =>
                  t.type === "tasks" &&
                  !t.done &&
                  (id === "today"
                    ? t.date === day()
                    : id === "inbox"
                      ? !t.project
                      : t.project === id),
              ).length;
            return (
              <button
                key={id}
                style={{ paddingLeft: 28 + depth * 12 }}
                className={"branch " + (s.active === id ? "selected" : "")}
                onContextMenu={(e) => popup(e, id, s)}
                onClick={() => s.open(id)}
              >
                {r?.type === "projects" ? (
                  <Folder color={r.color} />
                ) : (
                  <Icon id={id} />
                )}
                <span>{s.title(id)}</span>
                {!!count && <small>{count}</small>}
              </button>
            );
          }}
        />
      )}
    </section>
  );
}
function resize(set: (n: number) => void, axis: string) {
  return (e: React.PointerEvent) => {
    e.preventDefault();
    document.onpointermove = (p) =>
      set(
        Math.max(
          150,
          Math.min(
            axis === "b" ? innerHeight * 0.55 : innerWidth * 0.38,
            axis === "l"
              ? p.clientX - 49
              : axis === "r"
                ? innerWidth - p.clientX
                : innerHeight - p.clientY - 23,
          ),
        ),
      );
    document.onpointerup = () => (document.onpointermove = null);
  };
}
function Shell() {
  const s = useStudio(),
    { active, left, right, bottom, commands, context, data } = s;
  const id = context?.[2] || "",
    rec = s.get(id),
    pinned = s.pins.includes(id);
  const actions: Record<string, () => void> = {
    "Открыть справа": () => {
      s.open(id, true);
    },
    [pinned ? "Открепить" : "Закрепить"]: () => {
      s.open(id);
      s.pin(pinned ? s.pins.filter((x) => x !== id) : [...s.pins, id]);
    },
  };
  if (!pinned)
    actions["Закрыть"] = () => s.ref.current?.getPanel(id)?.api.close();
  if (rec) {
    actions[rec.star ? "Убрать из избранного" : "В избранное"] = () =>
      s.update(rec, { star: !rec.star });
    actions.Удалить = () => s.remove(id);
  }
  const results =
    s.menu === "commands"
      ? Object.entries(commands)
      : [...pages, ...data]
          .filter((x) =>
            (x.title + ("body" in x ? x.body : ""))
              .toLowerCase()
              .includes(s.query.toLowerCase()),
          )
          .map((x) => [s.title(x.id), () => s.open(x.id)] as const);
  const filtered = results.filter(
    ([k]) =>
      s.menu !== "commands" || k.toLowerCase().includes(s.query.toLowerCase()),
  );
  const projects = data.filter((r) => r.type === "projects");
  return (
    <div
      style={s.customTheme as React.CSSProperties}
      className={"shell " + (s.light ? "light" : "")}
      onClick={() => s.C(null)}
    >
      <Alarms />
      <header>
        <Layers className="logo" />
        Personal Studio
        <button title="Палитра команд" onClick={() => s.palette("commands")}>
          <ChevronDown />
        </button>
        <button className="search" onClick={() => s.palette("search")}>
          <Search />
          Поиск в рабочей области<kbd>Ctrl K</kbd>
        </button>
        <button title="Проводник" onClick={commands.Проводник}>
          <PanelLeft />
        </button>
        <button title="Нижняя панель" onClick={commands.Уведомления}>
          <PanelBottom />
        </button>
        <button title="Свойства" onClick={commands.Свойства}>
          <PanelRight />
        </button>
      </header>
      <main>
        <nav>
          {s.order
            .flatMap((id) => modules.filter((m) => m.id === id))
            .map((m) => (
              <button
                key={m.id}
                title={m.title}
                className={(s.get(active)?.type || active) === m.id ? "on" : ""}
                onClick={() => s.open(m.id)}
              >
                <m.icon />
              </button>
            ))}
          <i />
          <button title="Сменить тему" onClick={commands["Сменить тему"]}>
            {s.light ? <Moon /> : <Sun />}
          </button>
          <button title="Настройки" onClick={() => s.open("settings")}>
            <Settings />
          </button>
        </nav>
        {!!left && (
          <aside style={{ width: left }}>
            <div className="handle" onPointerDown={resize(s.L, "l")} />
            <label>
              Проводник
              <i />
              <button title="Команды" onClick={() => s.palette("commands")}>
                <Ellipsis />
              </button>
            </label>
            <Tree label="Рабочая область" ids={modules.map((m) => m.id)} />
            <Tree label="Быстрый доступ" ids={["inbox", "today", "stars"]} />
            <Tree
              label="Проекты"
              ids={projects.map((p) => p.id)}
              create="projects"
            />
            <Tree
              label="Заметки"
              ids={data.filter((r) => r.type === "notes").map((r) => r.id)}
              create="notes"
            />
          </aside>
        )}
        <article>
          <div className="dock dockview-theme-dark">
            <DockviewReact
              components={panel}
              tabComponents={tabs}
              onReady={s.ready}
              rightHeaderActionsComponent={Tools}
              watermarkComponent={Welcome}
            />
          </div>
          {!!bottom && (
            <div className="bottom" style={{ height: bottom }}>
              <div className="drag" onPointerDown={resize(s.D, "b")} />
              <label>
                Уведомления
                <i />
                <button onClick={commands.Уведомления}>
                  <X />
                </button>
              </label>
              {s.logs.length
                ? s.logs.map((x, i) => {
                    const entry = s.data.find((r) =>
                      x.endsWith("• " + r.title),
                    );
                    return entry ? (
                      <button key={i} onClick={() => s.open(entry.id)}>
                        {x}
                      </button>
                    ) : (
                      <p key={i}>{x}</p>
                    );
                  })
                : "Нет уведомлений"}
            </div>
          )}
        </article>
        {!!right && (
          <aside className="right" style={{ width: right }}>
            <div className="handle" onPointerDown={resize(s.B, "r")} />
            <label>
              Свойства
              <i />
              <button onClick={commands.Свойства}>
                <X />
              </button>
            </label>
            <Inspector title={s.title(active)}>
              {s.get(active) ? (
                <>
                  <input
                    aria-label="Название объекта"
                    value={s.get(active)!.title}
                    onChange={(e) =>
                      s.update(s.get(active)!, { title: e.target.value })
                    }
                  />
                  <Fields r={s.get(active)!} />
                </>
              ) : (
                <>
                  <p>
                    Записей в разделе ·{" "}
                    {
                      data.filter((r) => active === "home" || r.type === active)
                        .length
                    }
                  </p>
                  <p>Выберите запись для редактирования свойств</p>
                </>
              )}
            </Inspector>
          </aside>
        )}
      </main>
      <footer>
        <Layers /> Personal Studio <span>v0.2</span>
        {s.demo && (
          <button onClick={() => s.open("settings")}>Демоданные</button>
        )}
        <i />
        <Database />
        {s.status}
        <button onClick={commands.Уведомления}>
          <Bell />
          {s.logs.length || ""}
        </button>
      </footer>
      {context && (
        <ContextMenu x={context[0]} y={context[1]} actions={actions} />
      )}
      {s.menu && (
        <CommandPalette
          close={() => s.M("")}
          placeholder={
            s.menu === "commands"
              ? "Введите команду"
              : "Поиск по названию и содержимому"
          }
          query={s.query}
          set={s.Q}
          results={filtered}
        />
      )}
    </div>
  );
}
function Tools() {
  const s = useStudio();
  return (
    <button title="Разделить редактор" onClick={s.split}>
      <Columns2 />
    </button>
  );
}
function Welcome() {
  const s = useStudio();
  return <button onClick={() => s.open("home")}>Открыть обзор</button>;
}
export function Rows({ rows }: { rows: R[] }) {
  const s = useStudio();
  return (
    <>
      {rows.map((r) => {
        const p = s.get(r.project);
        return (
          <div
            className={"row " + (r.done ? "done" : "")}
            key={r.id}
            onContextMenu={(e) => popup(e, r.id, s)}
            onClick={() => s.open(r.id)}
          >
            {r.type === "tasks" ? (
              <button
                title="Готово"
                className="circle"
                onClick={(e) => {
                  e.stopPropagation();
                  s.update(r, { done: !r.done });
                }}
              >
                {r.done ? <Check /> : null}
              </button>
            ) : (
              <Icon id={r.id} />
            )}
            <span>{s.title(r.id)}</span>
            {p && (
              <small style={{ color: p.color, background: p.color + "17" }}>
                {p.title}
              </small>
            )}
            {r.priority && (
              <Flag
                className={
                  "flag " + (r.priority === "Высокий" ? "high" : "medium")
                }
                stroke={r.priority === "Высокий" ? colors[4] : colors[3]}
              />
            )}
            {r.date && <time>{r.date !== day() ? fmt(r.date) : r.time}</time>}
          </div>
        );
      })}
      {!rows.length && <p>Нет записей</p>}
    </>
  );
}
function Overview({ calendar }: { calendar: boolean }) {
  const s = useStudio(),
    [offset, set] = useState(0),
    date = day(offset);
  const tasks = s.data.filter((r) => r.type === "tasks" && r.date === date),
    done = tasks.filter((r) => r.done).length;
  const events = s.data
    .filter((r) => r.type === "calendar" && occurs(r, date))
    .sort((a, b) => a.time.localeCompare(b.time));
  const start = offset - ((new Date(date + "T12:00").getDay() + 6) % 7);
  const [custom, toggle] = useState(false);
  const late = s.data.filter(
    (r) => r.type === "tasks" && !r.done && r.date && r.date < date,
  );
  const alerts = s.data.filter((r) => r.type === "reminders" && !r.done);
  const [layout, arrange] = saved("widgets", [0, 2, 1, 3, 4, 5, 6]);
  const widgets = [
    <div>
      <h3>
        <SquareCheckBig />
        Задачи {offset ? "на день" : "на сегодня"}
        <b>
          {done} / {tasks.length}
        </b>
        <i />
        <button onClick={() => s.open("tasks")}>
          Все задачи <ArrowRight />
        </button>
      </h3>
      <div className="progress">
        <div style={{ width: (100 * done) / (tasks.length || 1) + "%" }} />
      </div>
      <Rows rows={tasks} />
      <button className="more" onClick={() => s.add("tasks", "", date)}>
        <Plus />
        Добавить задачу
      </button>
    </div>,
    <div>
      <h3>
        <NotebookIcon />
        Последние заметки
        <i />
        <button onClick={() => s.open("notes")}>
          Все заметки <ArrowRight />
        </button>
      </h3>
      <Rows rows={s.data.filter((r) => r.type === "notes").slice(0, 4)} />
    </div>,
    <div>
      <h3>
        <CalendarDays />
        Расписание
        <i />
        <button
          title="Создать событие"
          onClick={() => s.add("calendar", "", date)}
        >
          <Plus />
        </button>
      </h3>
      <div className="week">
        {Array.from({ length: 7 }, (_, i) => (
          <button
            key={i}
            className={start + i === offset ? "current" : ""}
            onClick={() => set(start + i)}
          >
            {"Пн Вт Ср Чт Пт Сб Вс".split(" ")[i]}
            <strong>{Number(day(start + i).slice(-2))}</strong>
          </button>
        ))}
      </div>
      {events.map((r) => {
        let p = s.get(r.project);
        return (
          <button key={r.id} className="event" onClick={() => s.open(r.id)}>
            <time>
              {r.time || "День"}
              <p>{r.body}</p>
            </time>
            <div style={{ borderColor: p?.color || r.color }}>
              {s.title(r.id)}
              <p>{p?.title || "Календарь"}</p>
            </div>
          </button>
        );
      })}
      {!events.length && <p>Событий нет</p>}
    </div>,
    <div>
      <h3>
        <FolderOpen />
        Активные проекты
      </h3>
      {s.data
        .filter((r) => r.type === "projects")
        .map((p) => {
          let t = s.data.filter(
            (r) => r.project === p.id && r.type === "tasks",
          );
          return (
            <button className="project" key={p.id} onClick={() => s.open(p.id)}>
              <Folder color={p.color} />
              {s.title(p.id)}
              <i />
              <ProgressBar
                value={t.filter((r) => r.done).length / (t.length || 1)}
              />
              <small>
                {t.filter((r) => r.done).length} / {t.length}
              </small>
            </button>
          );
        })}
    </div>,
    <div>
      <h3>
        <TriangleAlert />
        Просрочено
      </h3>
      <Rows rows={late} />
    </div>,
    <div>
      <h3>
        <Bell />
        Напоминания
        <i />
        <button onClick={() => s.add("reminders", "", date)}>
          <Plus />
        </button>
      </h3>
      <Rows rows={alerts} />
    </div>,
    <div>
      <h3>
        <Info />
        Интеграции
      </h3>
      <p>Почта, GitHub и GitLab не подключены</p>
    </div>,
  ];
  function widget(i: number) {
    return (
      (calendar || !s.hidden.includes(String(i))) && (
        <div key={i} className="widget">
          {widgets[i]}
        </div>
      )
    );
  }
  return (
    <>
      <div className="heading">
        <h1>{calendar ? "Календарь" : "Мой день"}</h1>
        <i />
        {!calendar && (
          <button title="Виджеты" onClick={() => toggle(!custom)}>
            <SlidersHorizontal />
          </button>
        )}
        <button
          className="primary"
          onClick={() => s.add(calendar ? "calendar" : "tasks", "", date)}
        >
          <Plus />
          {calendar ? "Событие" : "Новая задача"}
        </button>
        <Dropdown
          label="Ещё"
          actions={Object.fromEntries(
            modules
              .filter((m) => m.singular)
              .map((m) => [
                "Создать " + m.singular,
                () =>
                  s.add(
                    m.id,
                    "",
                    ["tasks", "calendar", "reminders"].includes(m.id)
                      ? date
                      : undefined,
                  ),
              ]),
          )}
        />
      </div>
      <div className="date">
        <button onClick={() => set(0)}>{offset ? "Сегодня" : null}</button>
        {fmt(date, {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }).replace(/^./, (x) => x.toUpperCase())}
        <button onClick={() => set(offset - 1)}>
          <ChevronLeft />
        </button>
        <button onClick={() => set(offset + 1)}>
          <ChevronRight />
        </button>
      </div>
      {custom &&
        [
          "Задачи",
          "Заметки",
          "Расписание",
          "Проекты",
          "Просрочено",
          "Напоминания",
          "Интеграции",
        ].map((x, i) => (
          <div className="inline" key={i}>
            <button
              onClick={() => {
                const l = [...layout];
                l.splice(l.indexOf(i), 1);
                arrange([i, ...l]);
              }}
              title="Переместить в начало"
            >
              ↑
            </button>
            <button
              onClick={() =>
                s.hide(
                  s.hidden.includes(String(i))
                    ? s.hidden.filter((k) => k !== String(i))
                    : [...s.hidden, String(i)],
                )
              }
            >
              {s.hidden.includes(String(i)) ? <Circle /> : <Check />}
              {x}
            </button>
          </div>
        ))}
      <div className="stats">
        {[
          ["Задачи", tasks.length, ListTodo, "tasks"],
          ["Выполнено", done, CheckCircle2, "today"],
          ["События", events.length, CalendarClock, "calendar"],
          ["Просрочено", late.length, TriangleAlert, "tasks"],
        ].map(([text, n, I, id]) => {
          const Sym = I as typeof ListTodo;
          return (
            <button key={String(text)} onClick={() => s.open(String(id))}>
              <Sym />
              <strong>{String(n)}</strong>
              {String(text)}
            </button>
          );
        })}
      </div>
      <div className="grid">
        {[0, 1].map((col) => (
          <div key={col}>
            {layout.filter((_, j) => j % 2 === col).map(widget)}
          </div>
        ))}
      </div>
    </>
  );
}
function NotebookIcon() {
  return <FileText />;
}
function Form({ r }: { r: R }) {
  const s = useStudio(),
    change =
      (k: keyof R) =>
      (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >,
      ) =>
        s.update(r, {
          [k]: e.target.value,
          ...(r.type === "reminders" && (k === "time" || k === "date")
            ? { alarm: "", fired: "" }
            : {}),
        });
  return (
    <div className="form">
      <h3>
        <Icon id={r.id} />
        {s.title(r.type)}
        <i />
        <button
          title="Избранное"
          onClick={() => s.update(r, { star: !r.star })}
        >
          <Star fill={r.star ? "currentColor" : "none"} />
        </button>
        <button title="Удалить" onClick={() => s.remove(r.id)}>
          <Trash2 />
        </button>
      </h3>
      <input
        autoFocus
        className="title"
        placeholder="Название"
        value={r.title}
        onChange={change("title")}
      />
      {r.type === "projects" ? (
        colors.map((c) => (
          <button key={c} onClick={() => s.update(r, { color: c })}>
            <Circle color={c} fill={r.color === c ? c : "none"} />
          </button>
        ))
      ) : (
        <select value={r.project} onChange={change("project")}>
          <option value="">Без проекта</option>
          {s.data
            .filter((p) => p.type === "projects")
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
        </select>
      )}
      <Fields r={r} />
      {["tasks", "calendar", "reminders"].includes(r.type) && (
        <>
          <input type="date" value={r.date} onChange={change("date")} />
          <input
            disabled={r.allDay}
            type="time"
            value={r.time}
            onChange={change("time")}
          />
        </>
      )}
      {r.type === "tasks" && (
        <>
          <select value={r.priority} onChange={change("priority")}>
            <option value="">Приоритет</option>
            <option>Средний</option>
            <option>Высокий</option>
          </select>
          <button onClick={() => s.update(r, { done: !r.done })}>
            {r.done ? "Вернуть в работу" : "Завершить"}
          </button>
        </>
      )}
      {r.type === "calendar" ? (
        <>
          До{" "}
          <input
            disabled={r.allDay}
            type="time"
            value={r.body}
            onChange={change("body")}
          />
        </>
      ) : (
        <textarea
          placeholder="Описание"
          value={r.body}
          onChange={change("body")}
        />
      )}
      <button
        className="primary"
        onClick={() => s.ref.current?.getPanel(r.id)?.api.close()}
      >
        Готово
      </button>{" "}
      Изменения сохраняются автоматически
      {r.type === "projects" && (
        <>
          <h3>
            Связанные записи
            <button onClick={() => s.add("tasks", r.id)}>
              <Plus />
              Задача
            </button>
          </h3>
          <Rows rows={s.data.filter((t) => t.project === r.id)} />
        </>
      )}
    </div>
  );
}
function Preferences() {
  const s = useStudio(),
    [query, setQuery] = useState("");
  const match = (v: string) => v.toLowerCase().includes(query.toLowerCase());
  return (
    <>
      <h1>Настройки</h1>
      <input
        type="search"
        placeholder="Поиск по настройкам"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ThemeSettings q={query} />
      {match("Оформление тема") && (
        <>
          <h3>Оформление</h3>
          <button onClick={() => s.theme(!s.light)}>
            Тема • {s.light ? "Светлая" : "Тёмная"}
          </button>
        </>
      )}
      {match(
        "Данные хранилище резервное копирование импорт экспорт демо безопасность",
      ) && (
        <>
          <h3>Данные и резервные копии</h3>
          <p>
            Хранилище • {s.status}. Снимки доступны при подключении к FastAPI.
            Файлы базы не зашифрованы.
          </p>
          <a
            download="studio.json"
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(s.data))
            }
          >
            Экспорт JSON
          </a>
          <button
            onClick={async () => {
              try {
                const response = await requestAPI("/api/backup");
                if (!response.ok) throw Error();
                const { items: records, demo }: { items: R[]; demo: boolean } =
                  await response.json();
                if (!Array.isArray(records)) throw Error();
                if (confirm("Заменить текущие записи последней копией?")) {
                  localStorage.setItem("items", JSON.stringify(records));
                  localStorage.pending = "1";
                  localStorage.removeItem("layout");
                  localStorage.setItem("demo", JSON.stringify(demo));
                  location.reload();
                }
              } catch {
                alert("Копия недоступна");
              }
            }}
          >
            Восстановить последнюю копию
          </button>
          <button
            onClick={async () => {
              try {
                const res = await requestAPI("/api/backup", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ demo: s.demo, items: s.data }),
                });
                if (!res.ok) throw Error();
                alert("Копия сохранена в SQLite");
              } catch {
                alert("Для резервирования запустите версию FastAPI");
              }
            }}
          >
            Сохранить копию на сервере
          </button>
          {s.demo && (
            <button
              onClick={() => {
                if (
                  confirm(
                    "Удалить только помеченные примеры? Записи v0.1 без меток сохранятся.",
                  )
                ) {
                  const ids = s.data.filter((r) => r.demo).map((r) => r.id);
                  ids.forEach((id) => s.ref.current?.getPanel(id)?.api.close());
                  s.setData((d) =>
                    d
                      .filter((r) => !r.demo)
                      .map((r) => ({
                        ...r,
                        ...Object.fromEntries(
                          ["project", "parent", "depends", "person", "link"]
                            .filter((k) =>
                              ids.includes(String(r[k as keyof R])),
                            )
                            .map((k) => [k, ""]),
                        ),
                      })),
                  );
                  s.setDemo(false);
                }
              }}
            >
              Удалить демонстрационные записи
            </button>
          )}
        </>
      )}
      {match("горячие сочетания клавиш") && (
        <>
          <h3>Сочетания клавиш</h3>
          <p>
            Ctrl K — поиск · Ctrl Shift P — команды · Ctrl B — проводник · Ctrl
            J — уведомления · Ctrl Enter — создать задачу · Ctrl 1–7 — модули
          </p>
        </>
      )}
      {match("информация о приложении") && <p>Personal Studio 0.2 · Arctic</p>}
    </>
  );
}
function Editor({ api }: IDockviewPanelProps) {
  const s = useStudio(),
    id = api.id,
    r = s.get(id),
    m = s.page(id),
    [q, set] = useState("");
  const rows = s.data.filter(
    (t) =>
      (id === "today"
        ? t.type === "tasks" && t.date === day()
        : id === "stars"
          ? t.star
          : id === "inbox"
            ? t.type === "tasks" && !t.project
            : t.type === id) &&
      (t.title + t.body).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <div className="editor">
      <div className="content">
        {r ? (
          <Form r={r} />
        ) : id === "kit" ? (
          <Kit />
        ) : id === "calendar" ? (
          <Agenda />
        ) : ["tasks", "projects", "reminders"].includes(id) ? (
          <Planner type={id} />
        ) : id === "home" ? (
          <Overview calendar={false} />
        ) : id === "settings" ? (
          <Preferences />
        ) : m?.view ? (
          m.view(id)
        ) : (
          <>
            <div className="heading">
              <h1>{s.title(id)}</h1>
              <i />
              {id !== "stars" && (
                <button
                  className="primary"
                  onClick={() => s.add(m?.singular ? id : "tasks")}
                >
                  <Plus />
                  Добавить
                </button>
              )}
            </div>
            <input
              placeholder="Фильтр"
              value={q}
              onChange={(e) => set(e.target.value)}
            />
            <Rows rows={rows} />
          </>
        )}
      </div>
    </div>
  );
}
function App() {
  return (
    <Store.Provider value={controller()}>
      <Shell />
    </Store.Provider>
  );
}
hydrate().then(() =>
  createRoot(document.getElementById("root")!).render(<App />),
);
