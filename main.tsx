import React from "react";
import { createRoot } from "react-dom/client";
import {
  DockviewReact,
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
  X,
  ChevronDown,
  Settings,
  Bell,
  Pin,
  Sun,
  Moon,
  Layers,
  Database,
} from "lucide-react";
import { modules, pages } from "./model";
import "@fontsource-variable/roboto";
import "@fontsource-variable/roboto-mono";
import "./style.css";

import { ContextMenu, CommandPalette } from "./ui";
import { hydrate } from "./storage";
import { Store, controller, useStudio } from "./workbench/controller";
import { moduleFor } from "./workbench/registry";
import { Side, Details, Bottom, Assistant } from "./workbench/panels";
import { Bot, List } from "lucide-react";
import { Dialog } from "./ui";
import { Alarms } from "./modules/alarms";
import { Welcome } from "./workbench/start";
import { ProjectDialog } from "./projects/tree";
import { CreateTask } from "./modules/create";
import { Icon, popup } from "./workbench/rows";
const panel = { editor: Editor },
  tabs = { tab: DocumentTab };
function DocumentTab({ api }: IDockviewPanelHeaderProps) {
  const s = useStudio(),
    id = api.id;
  return (
    <div
      className={"tab " + (s.peek === id ? "preview" : "")}
      title={s.title(id)}
      onDoubleClick={() => s.preview("")}
      onContextMenu={(e) => popup(e, id, s)}
    >
      <Icon id={id} />
      <span>{s.title(id)}</span>
      {s.get(id) && s.dirty.includes(id) && (
        <small title="Не сохранено">●</small>
      )}
      <button
        aria-label={s.pins.includes(id) ? "Открепить" : "Закрыть"}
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
              ? p.clientX - 46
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
  if (!pinned && s.ref.current?.getPanel(id))
    actions["Закрыть"] = () => s.ref.current?.getPanel(id)?.api.close();
  if (rec) {
    actions[rec.star ? "Убрать из избранного" : "В избранное"] = () =>
      s.update(rec, { star: !rec.star });
    if (!id.startsWith("github:")) actions.Удалить = () => s.remove(id);
  }
  if (id.startsWith("module:")) {
    const key = id.slice(7);
    for (const x of Object.keys(actions)) delete actions[x];
    actions["Закрепить вверху"] = () =>
      s.reorder([key, ...s.order.filter((x) => x !== key)]);
    actions["Скрыть модуль"] = () =>
      s.reorder(s.order.filter((x) => x !== key));
  }
  const current = s.ref.current?.getPanel(id);
  if (current) {
    const group = current.group.panels;
    const close = (ids: string[]) =>
      ids
        .filter((x) => !s.pins.includes(x))
        .forEach((x) => s.ref.current?.getPanel(x)?.api.close());
    actions["Закрыть остальные"] = () =>
      close(s.tabIds.filter((x) => x !== id));
    actions["Закрыть справа"] = () =>
      close(group.slice(group.indexOf(current) + 1).map((p) => p.id));
    actions["Закрыть все"] = () => close(s.tabIds);
    if (s.closed.length) actions["Вернуть закрытую"] = s.restore;
  }
  if (rec) Object.assign(actions, moduleFor(rec.type)?.menu?.(s, rec));
  for (const [name, fn] of Object.entries(moduleFor(s.owner)?.local || {}))
    commands[name] = () => fn(s);
  const results =
    s.menu === "tabs"
      ? s.tabIds.map((x) => [s.title(x), () => s.open(x)] as const)
      : s.menu === "commands"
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
      s.menu === "search" || k.toLowerCase().includes(s.query.toLowerCase()),
  );
  const def = moduleFor(s.owner),
    canInspect = !!def?.inspector,
    hasSide =
      !!def &&
      !["home", "assistant", "kit", "explorer", "stars"].includes(s.owner) &&
      s.prefs["side:" + s.owner] !== "off";
  return (
    <div
      style={
        {
          ...s.customTheme,
          "--size": (s.prefs.font || 13) + "px",
        } as React.CSSProperties
      }
      data-theme={
        s.light ? "light" : s.mode === "graphite" ? "graphite" : "dark"
      }
      className={"shell " + (s.light ? "light" : "")}
      onClick={() => s.C(null)}
    >
      <Alarms />
      {s.projectDraft && <ProjectDialog initial={s.projectDraft} />}
      {s.pending && <CreateTask initial={s.pending} />}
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
        <button
          title="Проводник"
          disabled={!hasSide}
          onClick={commands.Проводник}
        >
          <PanelLeft />
        </button>
        <button title="Нижняя панель" onClick={commands.Уведомления}>
          <PanelBottom />
        </button>
        <button
          title="Свойства"
          disabled={!canInspect && !s.assistant}
          onClick={commands.Свойства}
        >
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
                data-ready={moduleFor(m.id)?.ready}
                onContextMenu={(e) => {
                  e.preventDefault();
                  s.C([
                    48,
                    Math.min(innerHeight - 140, e.clientY),
                    "module:" + m.id,
                  ]);
                }}
                className={(s.get(active)?.type || active) === m.id ? "on" : ""}
                onClick={() => s.open(m.id)}
              >
                <m.icon />
              </button>
            ))}
          <i />
          <button
            title={
              s.prefs.model ? "Помощник · Ollama" : "Помощник · без модели"
            }
            onClick={() => {
              if (s.ref.current?.getPanel("assistant")) s.open("assistant");
              else {
                s.chat(!s.assistant);
                s.B(s.assistant ? 0 : 286);
              }
            }}
          >
            <Bot />
          </button>
          <button title="Сменить тему" onClick={commands["Сменить тему"]}>
            {s.light ? <Moon /> : <Sun />}
          </button>
          <button title="Настройки" onClick={() => s.open("settings")}>
            <Settings />
          </button>
        </nav>
        {!!left && hasSide && (
          <aside style={{ width: left }}>
            <div className="handle" onPointerDown={resize(s.L, "l")} />
            <Side />{" "}
          </aside>
        )}
        <article>
          <div
            className={"dock dockview-theme-" + (s.light ? "light" : "dark")}
          >
            <DockviewReact
              components={panel}
              tabComponents={tabs}
              onReady={s.ready}
              rightHeaderActionsComponent={Tools}
              watermarkComponent={() => null}
            />
            {!s.tabIds.length && <Welcome />}
          </div>
          {!!bottom && (
            <div className="bottom" style={{ height: bottom }}>
              <div className="drag" onPointerDown={resize(s.D, "b")} />
              <Bottom />{" "}
            </div>
          )}
        </article>
        {!!right && (canInspect || s.assistant) && (
          <aside className="right" style={{ width: right }}>
            <div className="handle" onPointerDown={resize(s.B, "r")} />
            {s.assistant ? <Assistant /> : <Details />}
          </aside>
        )}
      </main>
      {s.properties && s.get(s.properties) && (
        <Dialog title="Свойства" close={() => s.showProps("")}>
          <Details record={s.get(s.properties)} />
        </Dialog>
      )}
      <footer>
        <Layers /> Personal Studio <span>v0.5.1</span>
        {s.demo && (
          <button onClick={() => s.open("settings")}>Демоданные</button>
        )}
        <i />
        <span>
          {s.git.busy
            ? "GitHub · обновление…"
            : s.git.accounts.some((a) => a.connected)
              ? "GitHub · подключён"
              : "Локально"}
        </span>
        <Database />
        {s.status}
        <button onClick={commands.Уведомления}>
          <Bell />
          {s.unread || ""}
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
    <div className="inline" style={{ flexWrap: "nowrap" }}>
      <button title="Список вкладок" onClick={() => s.palette("tabs")}>
        <List />
      </button>
      <button title="Разделить редактор" onClick={s.split}>
        <Columns2 />
      </button>
    </div>
  );
}
function Editor({ api }: IDockviewPanelProps) {
  const s = useStudio(),
    r = s.get(api.id),
    mod = moduleFor(r?.type || api.id),
    Page = mod?.view,
    Card = mod?.card;
  return (
    <div className="editor" data-view={api.id}>
      <div className="content">
        {r && Card ? <Card r={r} /> : Page ? <Page /> : <Welcome />}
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
