import { useState } from "react";
import { useStudio, saved } from "../workbench/controller";
import { Rows } from "../workbench/rows";
import { day } from "../model";
import { Button, IconButton, ProgressBar, Checkbox } from "../ui";
import {
  Plus,
  Bell,
  Star,
  SlidersHorizontal,
  FileText,
  CalendarDays,
} from "lucide-react";
import {
  ListChecks,
  TriangleAlert,
  CheckCircle2,
  AlarmClock,
  ArrowUpRight,
  NotebookPen,
  Lightbulb,
  SquareCheckBig,
} from "lucide-react";
import { Dialog } from "../ui";
import { occurs } from "./dates";
const labels = [
  "Задачи на сегодня",
  "Расписание",
  "Требует внимания",
  "Быстрые действия",
  "Активные проекты",
  "Последние заметки",
  "Почта",
  "Студенты",
  "Репозитории",
];
export function Dashboard() {
  const s = useStudio(),
    [settings, show] = useState(false),
    [widgets, set] = saved("softWidgets", [0, 1, 2, 3]);
  const today = day(),
    tasks = s.data
      .filter((t) => t.type === "tasks" && t.date === today)
      .sort(
        (a, b) =>
          Number(a.done) - Number(b.done) ||
          Number(b.priority === "Высокий") - Number(a.priority === "Высокий") ||
          a.time.localeCompare(b.time),
      ),
    done = tasks.filter((x) => x.done).length;
  const events = s.data
    .filter((r) => r.type === "calendar" && occurs(r, today))
    .sort((a, b) => a.time.localeCompare(b.time));
  const late = s.data.filter(
      (r) => r.type === "tasks" && !r.done && r.date && r.date < today,
    ),
    reminders = s.data.filter(
      (r) =>
        r.type === "reminders" &&
        !r.done &&
        (r.alarm || r.date).slice(0, 10) <= today,
    );
  const stats = [
    ["Задачи", ListChecks, tasks.length, "Сегодня"],
    ["Выполнено", CheckCircle2, done, "Завершённые"],
    ["События", CalendarDays, events.length, ""],
    ["Просрочено", AlarmClock, late.length, "Просроченные"],
  ] as const;
  const attention = [...late, ...reminders],
    people = s.data.filter(
      (r) => r.type === "people" && r.meta?.role?.includes("Студент"),
    );
  const items = [
    tasks,
    events,
    attention,
    [],
    s.data.filter((r) => r.type === "projects" && !r.done),
    s.data
      .filter((r) => r.type === "notes")
      .sort((a, b) =>
        (b.meta?.modified || "").localeCompare(a.meta?.modified || ""),
      )
      .slice(0, 5),
    [],
    s.data.filter(
      (t) =>
        t.type === "tasks" && !t.done && people.some((p) => p.id === t.person),
    ),
    [],
  ];
  const actions = [
    ["tasks", "Задача", SquareCheckBig],
    ["calendar", "Событие", CalendarDays],
    ["notes", "Заметка", NotebookPen],
    ["ideas", "Идея", Lightbulb],
  ] as const;
  function widget(i: number) {
    const rows = items[i],
      id = [
        "tasks",
        "calendar",
        "tasks",
        "",
        "projects",
        "notes",
        "mail",
        "people",
        "repos",
      ][i];
    const Icon = [
      ListChecks,
      CalendarDays,
      TriangleAlert,
      Plus,
      FileText,
      NotebookPen,
      Bell,
      Star,
      FileText,
    ][i];
    return (
      <section className={"dayBox day" + i} key={i}>
        <h3>
          <Icon />
          {labels[i]}
          <i />
          {id && (
            <button
              onClick={() =>
                i === 2
                  ? s.navigate("tasks", "Просроченные")
                  : i === 0
                    ? s.navigate("tasks", "Сегодня")
                    : s.open(id)
              }
            >
              {i === 0 ? "Все задачи" : i === 2 ? "Просроченные" : ""}
              <ArrowUpRight />
            </button>
          )}
        </h3>
        {i === 0 && <ProgressBar value={done / (tasks.length || 1)} />}
        <div className="dayBody">
          {i === 3 ? (
            <div className="shortcuts">
              {actions.map(([key, label, Icon]) => (
                <button key={key} onClick={() => s.add(key)}>
                  <Icon />
                  {label}
                </button>
              ))}
            </div>
          ) : !rows.length ? (
            <p>
              {i === 8 || i === 6
                ? "Нет подключённых аккаунтов"
                : i === 2
                  ? "Срочных дел нет"
                  : "Записей пока нет"}
            </p>
          ) : i === 1 ? (
            rows.map((r) => (
              <button
                className="appointment"
                key={r.id}
                onClick={() => s.open(r.id)}
              >
                <time>
                  {r.time || "День"}
                  <small>{r.body}</small>
                </time>
                <span
                  style={{ borderColor: s.get(r.project)?.color || r.color }}
                >
                  {s.title(r.id)}
                  <small>
                    {r.calendar || s.get(r.project)?.title || "Личный"}
                  </small>
                </span>
              </button>
            ))
          ) : (
            <Rows rows={rows} />
          )}
        </div>
      </section>
    );
  }
  return (
    <div className="day">
      <div className="heading">
        <h1>Мой день</h1>
        <span>
          {new Date().toLocaleDateString("ru", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </span>
        <i />
        <IconButton title="Виджеты" onClick={() => show(true)}>
          <SlidersHorizontal />
        </IconButton>
        <button className="primary" onClick={() => s.add("tasks")}>
          <Plus />
          Новая задача
        </button>
      </div>
      <div className="stats">
        {stats.map(([name, Icon, count, filter]) => (
          <button
            key={name}
            onClick={() =>
              filter ? s.navigate("tasks", filter) : s.open("calendar")
            }
          >
            <Icon />
            <strong>{count}</strong>
            {name}
          </button>
        ))}
      </div>
      <div className="dayGrid">{widgets.map(widget)}</div>
      {settings && (
        <Dialog title="Виджеты дня" close={() => show(false)}>
          {labels.map((x, i) => (
            <div className="bar" key={x}>
              <Checkbox
                aria-label={x}
                checked={widgets.includes(i)}
                onChange={() =>
                  set(
                    widgets.includes(i)
                      ? widgets.filter((y) => y !== i)
                      : [...widgets, i],
                  )
                }
              />
              {x}
              <i />
              {widgets.includes(i) && (
                <button
                  onClick={() => set([i, ...widgets.filter((y) => y !== i)])}
                >
                  В начало
                </button>
              )}
            </div>
          ))}
          <Button onClick={() => set([0, 1, 2, 3])}>Сбросить</Button>
        </Dialog>
      )}
    </div>
  );
}
