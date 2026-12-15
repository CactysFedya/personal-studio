import { unread } from "./inbox";
import { useState } from "react";
import { useStudio } from "../workbench/controller";
import { Rows } from "../workbench/rows";
import { day } from "../model";
import { ProgressBar, IconButton } from "../ui";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { occurs } from "./dates";
export const sections: Record<string, string> = {
  tasks: "Задачи на день",
  calendar: "Расписание",
  attention: "Требует внимания",
  mail: "Почта",
  projects: "Активные проекты",
  notes: "Последние заметки",
  ideas: "Идеи",
  students: "Студенты",
  staff: "Сотрудники",
  repos: "Репозитории",
};
export function Dashboard() {
  const s = useStudio(),
    [offset, set] = useState(0),
    today = day(offset);
  const tasks = s.data
    .filter((t) => t.type === "tasks" && t.date === today)
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        Number(b.priority === "Высокий") - Number(a.priority === "Высокий") ||
        a.time.localeCompare(b.time),
    );
  const events = s.data
    .filter((r) => r.type === "calendar" && occurs(r, today))
    .sort((a, b) => a.time.localeCompare(b.time));
  const late = s.data.filter(
    (r) => r.type === "tasks" && !r.done && r.date && r.date < today,
  );
  const team = (role: string) =>
    s.data.filter(
      (r) =>
        r.type === "tasks" &&
        !r.done &&
        s.get(r.person || "")?.meta?.role?.includes(role),
    );
  const attention = [
    ...late,
    ...s.data.filter(
      (r) =>
        !r.done &&
        ((r.type === "reminders" &&
          (r.alarm || r.date).slice(0, 10) <= today) ||
          (r.type === "tasks" && r.date === today && r.priority === "Высокий")),
    ),
  ];
  const data: Record<string, typeof tasks> = {
    tasks,
    calendar: events,
    attention,
    mail: s.data.filter(unread),
    repos: s.data.filter((r) => r.type === "repos"),
    students: team("Студент"),
    staff: team("Сотрудник"),
    projects: s.data.filter((r) => r.type === "projects" && !r.done),
    ideas: s.data.filter((r) => r.type === "ideas" && r.status !== "Архив"),
    notes: s.data
      .filter((r) => r.type === "notes")
      .sort((a, b) =>
        (b.meta?.modified || "").localeCompare(a.meta?.modified || ""),
      ),
  };
  function go(key: string) {
    if (key === "mail") return s.navigate("mail", "Непрочитанные");
    if (key === "calendar") s.focusDay(today);
    if (key === "projects") return s.navigate("projects", "Активные");
    if (key === "notes" || key === "ideas") return s.navigate(key, "Все");
    if (key === "tasks" || key === "attention" || key === "done") {
      s.filter("tasksSearch", "");
      s.navigate(
        "tasks",
        key === "done"
          ? "Завершённые"
          : key === "attention"
            ? "Просроченные"
            : offset
              ? today
              : "Сегодня",
      );
      return;
    }
    if (key === "students" || key === "staff")
      return s.navigate("people", key === "staff" ? "Сотрудник" : "Студент");
    s.open(key);
  }
  const metrics = [
    ["tasks", "Задачи", tasks.length],
    ["done", "Выполнено", tasks.filter((x) => x.done).length],
    ["calendar", "События", events.length],
    [
      "mail",
      "Непрочитанные",
      s.data.some((x) => x.type === "mail" && x.status !== "Черновики")
        ? data.mail.length
        : "—",
    ],
    ["attention", "Просрочено", late.length],
  ] as const;
  return (
    <div className="day">
      <div className="heading">
        <h1>Мой день</h1>
        <IconButton title="Предыдущий день" onClick={() => set(offset - 1)}>
          <ChevronLeft />
        </IconButton>
        <button title="Сегодня" onClick={() => set(0)}>
          <CalendarDays />
          {new Date(today + "T12:00").toLocaleDateString("ru", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </button>
        <IconButton title="Следующий день" onClick={() => set(offset + 1)}>
          <ChevronRight />
        </IconButton>
        <i />
        <IconButton
          title="Настроить разделы"
          onClick={() => s.navigate("settings", "Мой день")}
        >
          <SlidersHorizontal />
        </IconButton>
        <button className="primary" onClick={() => s.add("tasks", "", today)}>
          <Plus />
          Новая задача
        </button>
      </div>
      <div className="metrics">
        {metrics.map(([key, label, value]) => (
          <button key={key} onClick={() => go(key)}>
            <strong className={key === "attention" && value ? "urgent" : ""}>
              {value}
            </strong>
            {label}
          </button>
        ))}
      </div>
      <div className="overview">
        {s.widgets.map((key) => {
          const rows = data[key],
            limit = key === "tasks" ? 6 : key === "calendar" ? 5 : 3;
          return (
            <section key={key}>
              <h3>
                {key === "tasks" && !offset
                  ? "Задачи на сегодня"
                  : sections[key]}{" "}
                <small>{rows?.length}</small>
                <i />
                <button onClick={() => go(key)}>
                  {key === "tasks" ? "Все задачи" : "Открыть"}
                  <ArrowUpRight />
                </button>
              </h3>
              {!rows ? (
                <p>Нет подключённых аккаунтов</p>
              ) : !rows.length ? (
                <p>
                  {key === "attention"
                    ? "Срочных дел нет"
                    : key === "mail"
                      ? "Нет непрочитанных локальных писем · Без синхронизации"
                      : key === "repos"
                        ? "Нет локальных снимков"
                        : "Нет записей"}
                </p>
              ) : key === "calendar" ? (
                rows.slice(0, limit).map((r) => (
                  <button
                    className="appointment"
                    key={r.id}
                    onClick={() => s.open(r.id)}
                  >
                    <time>
                      {r.time || "Весь день"}
                      {r.time && r.body ? " – " + r.body : ""}
                    </time>
                    <span>{r.title}</span>
                    <i />
                    <small>{r.calendar || "Личный"}</small>
                  </button>
                ))
              ) : key === "projects" ? (
                rows.slice(0, limit).map((r) => {
                  const all = s.data.filter(
                      (t) => t.project === r.id && t.type === "tasks",
                    ),
                    done = all.filter((t) => t.done).length;
                  return (
                    <button
                      className="appointment"
                      key={r.id}
                      onClick={() => s.open(r.id)}
                    >
                      <span>{r.title}</span>
                      <i />
                      <small>
                        {r.milestone} · открыто {all.length - done}
                      </small>
                      <ProgressBar value={all.length ? done / all.length : 0} />
                    </button>
                  );
                })
              ) : (
                <Rows rows={rows.slice(0, limit)} />
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
