import { useEffect, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGrid from "@fullcalendar/daygrid";
import timeGrid from "@fullcalendar/timegrid";
import interaction from "@fullcalendar/interaction";
import multiMonth from "@fullcalendar/multimonth";
import list from "@fullcalendar/list";
import ru from "@fullcalendar/core/locales/ru";
import ICAL from "ical.js";
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  Download,
  Upload,
  Bell,
  CalendarDays,
  Settings,
  Search,
} from "lucide-react";
import { saved, useStudio, Rows } from "./main";
import { modules, day, item, colors, type RecordItem as R } from "./model";
import {
  Button,
  PropertyGrid,
  Checkbox,
  DataTable,
  ProgressBar,
  SearchInput,
  Tabs,
  IconButton,
} from "./ui";
const calendars = [
  "Личный",
  "Рабочий",
  "Университет",
  "Исследования",
  "Сроки задач",
];
const frequencies = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"];
const states = ["В очереди", "В работе", "Готово"];
const dateOf = (d: Date) => d.toLocaleDateString("sv-SE");
const timeOf = (d: Date) => d.toTimeString().slice(0, 5);
export function advance(date: string, repeat: string) {
  const d = new Date(date + "T12:00");
  if (repeat === "MONTHLY" || repeat === "YEARLY") {
    const n = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + (repeat === "MONTHLY" ? 1 : 12));
    d.setDate(
      Math.min(n, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()),
    );
  } else d.setDate(d.getDate() + (repeat === "WEEKLY" ? 7 : 1));
  return dateOf(d);
}
function dates(r: R, start: string, end: string) {
  const out: string[] = [];
  if (!r.date) return out;
  let d = r.date;
  if (r.repeat === "DAILY" && d < start) d = start;
  while (d < end) {
    if (d >= start) out.push(d);
    if (!r.repeat) break;
    const n = advance(d, r.repeat);
    if (n <= d) break;
    d = n;
  }
  return out;
}
export function occurs(r: R, d: string) {
  return dates(r, d, advance(d, "")).length > 0;
}
function download(name: string, data: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportCalendar(rows: R[]) {
  const root = new ICAL.Component("vcalendar");
  root.addPropertyWithValue("version", "2.0");
  root.addPropertyWithValue("prodid", "-//Personal Studio//RU");
  for (const r of rows) {
    if (!r.date) continue;
    const ev = new ICAL.Event();
    ev.uid = r.id;
    ev.summary = r.title;
    ev.location = r.place || "";
    ev.description = r.details || "";
    const all = r.allDay || !r.time;
    ev.startDate = ICAL.Time.fromString(
      r.date + (all ? "" : "T" + r.time + ":00"),
      undefined,
    );
    if (all)
      ev.endDate = ICAL.Time.fromString(
        r.endDay || advance(r.date, ""),
        undefined,
      );
    else if (r.body)
      ev.endDate = ICAL.Time.fromString(
        (r.endDay || r.date) + "T" + r.body + ":00",
        undefined,
      );
    if (r.repeat)
      ev.component.addPropertyWithValue(
        "rrule",
        ICAL.Recur.fromString("FREQ=" + r.repeat),
      );
    ev.component.addPropertyWithValue(
      "dtstamp",
      ICAL.Time.fromJSDate(new Date(), true),
    );
    root.addSubcomponent(ev.component);
  }
  download("studio.ics", root.toString());
}
function parseCalendar(text: string) {
  const root = new ICAL.Component(ICAL.parse(text));
  if (root.name !== "vcalendar") throw Error("Ожидается VCALENDAR");
  return root.getAllSubcomponents("vevent").map((c) => {
    for (const name of ["dtstart", "dtend"]) {
      const zone = c.getFirstProperty(name)?.getParameter("tzid");
      if (
        zone &&
        !root
          .getAllSubcomponents("vtimezone")
          .some((t) => t.getFirstPropertyValue("tzid") === zone)
      )
        throw Error("Для TZID требуется VTIMEZONE");
    }
    const ev = new ICAL.Event(c),
      a = ev.startDate.toJSDate(),
      b = ev.endDate.toJSDate(),
      all = ev.startDate.isDate;
    const rule = c.getFirstPropertyValue("rrule")?.toString();
    if (
      (rule && !frequencies.some((f) => "FREQ=" + f === rule)) ||
      c.hasProperty("exdate") ||
      c.hasProperty("recurrence-id")
    )
      throw Error("Сложные повторы не поддерживаются");
    return {
      ...item(
        "calendar",
        ev.summary || "Событие",
        "",
        all ? "" : timeOf(a),
        all ? "" : timeOf(b),
      ),
      date: dateOf(a),
      endDay: dateOf(b),
      allDay: all,
      details: ev.description || "",
      place: ev.location || "",
      repeat: rule?.slice(5) || "",
    };
  });
}
const views: Record<string, string> = {
  День: "timeGridDay",
  Неделя: "timeGridWeek",
  Месяц: "dayGridMonth",
  Год: "multiMonthYear",
  Список: "listMonth",
};
export function Agenda() {
  const s = useStudio(),
    ref = useRef<FullCalendar>(null),
    file = useRef<HTMLInputElement>(null);
  const [view, change] = saved("calView", "Месяц"),
    [off, hide] = saved<string[]>("calHidden", []),
    [query, Q] = useState(""),
    [showSide, setSide] = useState(false),
    [title, T] = useState(""),
    [month, setMonth] = useState(day().slice(0, 7)),
    [focus, F] = useState(day());
  const box = useRef<HTMLDivElement>(null);
  const api = () => ref.current!.getApi();
  const first = new Date(month + "-01T12:00"),
    monday = (first.getDay() + 6) % 7;
  const category = (r: R) =>
    r.type === "tasks" ? calendars[4] : r.calendar || calendars[0];
  const rows = s.data.filter(
    (r) =>
      (r.type === "calendar" || (r.type === "tasks" && !r.done)) &&
      !off.includes(category(r)) &&
      (r.title + " " + r.details + " " + r.place)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const obs = new ResizeObserver(() => ref.current?.getApi().updateSize());
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  function shift(n: number) {
    setMonth(
      dateOf(new Date(first.getFullYear(), first.getMonth() + n, 1, 12)).slice(
        0,
        7,
      ),
    );
  }
  return (
    <div className="agenda">
      <div className={"calSide " + (showSide ? "visible" : "")}>
        <div className="bar">
          <IconButton title="Назад" onClick={() => shift(-1)}>
            <ChevronLeft />
          </IconButton>
          <i />
          {first.toLocaleDateString("ru", { month: "long", year: "numeric" })}
          <i />
          <IconButton title="Вперёд" onClick={() => shift(1)}>
            <ChevronRight />
          </IconButton>
        </div>
        <div className="mini">
          {"Пн Вт Ср Чт Пт Сб Вс".split(" ").map((d) => (
            <small key={d}>{d}</small>
          ))}
          {Array.from({ length: 42 }, (_, i) => {
            const d = new Date(first);
            d.setDate(1 + i - monday);
            const date = dateOf(d);
            return (
              <button
                key={i}
                className={
                  date === focus
                    ? "chosen"
                    : date === day()
                      ? "now"
                      : !date.startsWith(month)
                        ? "muted"
                        : ""
                }
                onClick={() => {
                  F(date);
                  api().gotoDate(date);
                }}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>
        <h3>Мои календари</h3>
        {calendars.map((x, i) => (
          <div className="bar" key={x}>
            <Checkbox
              style={{ accentColor: colors[i] }}
              checked={!off.includes(x)}
              aria-label={x}
              onChange={() =>
                hide(off.includes(x) ? off.filter((n) => n !== x) : [...off, x])
              }
            />
            {x}
          </div>
        ))}
        <p>{Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
      </div>
      <div className="calMain">
        <div className="bar">
          <Button className="narrowOnly" onClick={() => setSide(!showSide)}>
            <CalendarDays />
            Календари
          </Button>
          <Button onClick={() => api().today()}>Сегодня</Button>
          <IconButton title="Предыдущий период" onClick={() => api().prev()}>
            <ChevronLeft />
          </IconButton>
          <IconButton title="Следующий период" onClick={() => api().next()}>
            <ChevronRight />
          </IconButton>
          <strong>{title}</strong>
          <i />
          <Button
            className="primary"
            onClick={() => s.add("calendar", "", focus)}
          >
            <Plus />
            Событие
          </Button>
        </div>
        <div className="bar">
          <Tabs
            values={Object.keys(views)}
            value={view}
            onChange={(v) => {
              change(v);
              api().changeView(views[v]);
            }}
          />
          <i />
          <SearchInput
            value={query}
            placeholder="Поиск событий"
            onChange={(e) => Q(e.target.value)}
          />
          <IconButton
            title="Экспорт ICS"
            onClick={() =>
              exportCalendar(rows.filter((r) => r.type === "calendar"))
            }
          >
            <Download />
          </IconButton>
          <IconButton title="Импорт ICS" onClick={() => file.current?.click()}>
            <Upload />
          </IconButton>
          <input
            hidden
            ref={file}
            type="file"
            accept=".ics"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                const records = parseCalendar(await f.text());
                if (confirm("Добавить событий: " + records.length + "?"))
                  s.setData((d) => [...records, ...d]);
              } catch (err) {
                alert("Ошибка ICS • " + err);
              }
            }}
          />
        </div>
        <div ref={box} className="calendarBox">
          <FullCalendar
            ref={ref}
            plugins={[dayGrid, timeGrid, interaction, multiMonth, list]}
            locale={ru}
            headerToolbar={false}
            height="100%"
            initialView={views[view]}
            nowIndicator
            dayMaxEvents
            editable
            selectable
            scrollTime="08:00:00"
            datesSet={(info) => {
              T(info.view.title);
              const d = dateOf(info.view.calendar.getDate());
              F(d);
              setMonth(d.slice(0, 7));
            }}
            events={(arg, ok) =>
              ok(
                rows.flatMap((r) =>
                  dates(
                    r,
                    r.endDay && r.date < dateOf(arg.start)
                      ? r.date
                      : dateOf(arg.start),
                    dateOf(arg.end),
                  )
                    .filter(
                      (d) =>
                        d >= dateOf(arg.start) ||
                        (!!r.endDay &&
                          +new Date(d) +
                            (+new Date(r.endDay) - +new Date(r.date)) >=
                            +new Date(dateOf(arg.start))),
                    )
                    .map((date) => {
                      const all = r.allDay || !r.time,
                        idx = calendars.indexOf(category(r));
                      let end = r.endDay || date;
                      if (r.endDay && date !== r.date)
                        end = new Date(
                          +new Date(date) +
                            +new Date(r.endDay) -
                            +new Date(r.date),
                        )
                          .toISOString()
                          .slice(0, 10);
                      return {
                        id: r.id,
                        title: r.title || "Без названия",
                        start: date + (all ? "" : "T" + r.time),
                        end: all
                          ? r.endDay
                            ? end
                            : undefined
                          : r.type === "calendar" && r.body
                            ? end + "T" + r.body
                            : undefined,
                        allDay: !!all,
                        color: colors[idx],
                        textColor: "var(--fg)",
                        editable: !r.repeat,
                        durationEditable: r.type === "calendar",
                      };
                    }),
                ),
              )
            }
            eventClick={(e) => s.open(e.event.id)}
            select={(e) => {
              s.add("calendar", "", dateOf(e.start), {
                time: e.allDay ? "" : timeOf(e.start),
                body: e.allDay ? "" : timeOf(e.end),
                endDay: dateOf(e.end),
                allDay: e.allDay,
              });
              api().unselect();
            }}
            eventChange={({ event }) => {
              const r = s.get(event.id);
              if (!r || !event.start) return;
              s.update(r, {
                date: dateOf(event.start),
                time: event.allDay ? "" : timeOf(event.start),
                allDay: event.allDay,
                ...(r.type === "calendar"
                  ? {
                      endDay: event.end ? dateOf(event.end) : "",
                      body: event.end && !event.allDay ? timeOf(event.end) : "",
                    }
                  : {}),
              });
            }}
          />
        </div>
      </div>
    </div>
  );
}
export function Fields({ r }: { r: R }) {
  const s = useStudio();
  const task = r.type === "tasks",
    event = r.type === "calendar",
    project = r.type === "projects";
  function input(
    key: keyof R,
    label: string,
    type = "text",
    options?: string[][],
  ) {
    const value = String(r[key] || "");
    const set = (v: string) =>
      s.update(r, { [key]: v, ...(key === "alarm" ? { fired: "" } : {}) });
    return (
      <span>
        {label}
        {options ? (
          <select
            aria-label={label}
            value={value}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">—</option>
            {options.map(([id, text]) => (
              <option key={id} value={id}>
                {text || id}
              </option>
            ))}
          </select>
        ) : type === "area" ? (
          <textarea
            aria-label={label}
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        ) : (
          <input
            aria-label={label}
            type={type}
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        )}
      </span>
    );
  }
  const options = (type: string) =>
    s.data
      .filter((x) => x.type === type && x.id !== r.id)
      .map((x) => [x.id, x.title]);
  return (
    <>
      <PropertyGrid>
        {event && (
          <>
            <span>
              Календарь
              <select
                value={r.calendar || calendars[0]}
                onChange={(e) => s.update(r, { calendar: e.target.value })}
              >
                {calendars.slice(0, 4).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </span>
            {input("place", "Место")}
            {input("details", "Описание", "area")}
            {input(
              "endDay",
              r.allDay ? "Конец (исключая дату)" : "Дата окончания",
              "date",
            )}
            <span>
              Весь день
              <Checkbox
                checked={!!r.allDay}
                onChange={(e) =>
                  s.update(r, { allDay: e.target.checked, time: "", body: "" })
                }
              />
            </span>
          </>
        )}
        {(event || task || r.type === "reminders") && (
          <>
            {input(
              "repeat",
              "Повтор",
              "",
              frequencies.map((f, i) => [
                f,
                ["Ежедневно", "Еженедельно", "Ежемесячно", "Ежегодно"][i],
              ]),
            )}
            {input("alarm", "Напомнить", "datetime-local")}
          </>
        )}
        {(event || task || project) &&
          input(
            "person",
            event ? "Участник" : "Исполнитель",
            "",
            options("people"),
          )}
        {(project || task) && (
          <>
            <span>
              Статус
              <select
                value={r.done ? states[2] : r.status || states[0]}
                onChange={(e) =>
                  e.target.value === states[2]
                    ? s.update(r, { done: true })
                    : s.update(r, { status: e.target.value, done: false })
                }
              >
                {states.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </span>
            {input(
              "parent",
              task ? "Родительская задача" : "Родительский проект",
              "",
              options(r.type),
            )}
          </>
        )}
        {project && (
          <>
            {input("milestone", "Контрольная точка")}
            {input("date", "Целевой срок", "date")}
          </>
        )}
        {task && (
          <>
            {input("depends", "Зависит от", "", options("tasks"))}
            {input("checklist", "Чек-лист · по пункту на строку", "area")}
            {input("comments", "Комментарии", "area")}
          </>
        )}
        {input("tags", "Теги")}
        {input(
          "link",
          "Связанный объект",
          "",
          s.data.filter((x) => x.id !== r.id).map((x) => [x.id, x.title]),
        )}
      </PropertyGrid>
      {r.checklist?.split("\n").map(
        (x, i) =>
          x && (
            <div className="bar" key={i}>
              <Checkbox
                checked={x.startsWith("[x] ")}
                onChange={() =>
                  s.update(r, {
                    checklist: r
                      .checklist!.split("\n")
                      .map((y, j) =>
                        j !== i
                          ? y
                          : y.startsWith("[x] ")
                            ? y.slice(4)
                            : "[x] " + y,
                      )
                      .join("\n"),
                  })
                }
              />
              {x.replace(/^\[x\] /, "")}
            </div>
          ),
      )}
      {task && (
        <details>
          <summary>Вложения · {r.files?.length || 0}</summary>
          <input
            type="file"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (
                file.size > 262144 ||
                s.data.reduce(
                  (n, x) =>
                    n + (x.files || []).reduce((a, b) => a + b.data.length, 0),
                  0,
                ) +
                  file.size * 1.4 >
                  1500000
              )
                return alert("Лимит 256 КБ на файл и около 1 МБ суммарно");
              const reader = new FileReader();
              reader.onload = () =>
                s.update(r, {
                  files: [
                    ...(r.files || []),
                    {
                      name: file.name,
                      data: String(reader.result).split(",")[1],
                    },
                  ],
                });
              reader.readAsDataURL(file);
            }}
          />
          {r.files?.map((file, i) => (
            <div className="bar" key={i}>
              <a
                download={file.name}
                href={"data:application/octet-stream;base64," + file.data}
              >
                {file.name}
              </a>
              <Button
                onClick={() =>
                  s.update(r, { files: r.files?.filter((_, j) => i !== j) })
                }
              >
                Убрать
              </Button>
            </div>
          ))}
        </details>
      )}
      {r.link && (
        <Button onClick={() => s.open(r.link!)}>{s.title(r.link)}</Button>
      )}
      {event && (
        <Button
          onClick={() =>
            s.add("tasks", r.project, r.date, {
              link: r.id,
              title: r.title,
              time: r.time,
            })
          }
        >
          Создать задачу
        </Button>
      )}
      {(task || project) && (
        <Button
          onClick={() => s.add(r.type, r.project, undefined, { parent: r.id })}
        >
          <Plus />
          {task ? "Подзадача" : "Подпроект"}
        </Button>
      )}
      {s.data.some(
        (t) => t.parent === r.id || t.person === r.id || t.link === r.id,
      ) && (
        <Rows
          rows={s.data.filter(
            (t) => t.parent === r.id || t.person === r.id || t.link === r.id,
          )}
        />
      )}
      {r.history && (
        <details>
          <summary>История изменений</summary>
          {r.history.map((x, i) => (
            <p key={i}>{x}</p>
          ))}
        </details>
      )}
    </>
  );
}
export function Planner({ type }: { type: string }) {
  const s = useStudio(),
    [view, V] = saved(type + "View", "Список"),
    [q, Q] = useState(""),
    [filter, F] = useState("Все"),
    [sort, S] = useState("Срок"),
    [selected, select] = useState<string[]>([]),
    [project, P] = useState("");
  const task = type === "tasks",
    projects = type === "projects",
    alarms = type === "reminders";
  const [group, G] = saved(type + "Group", "Без группировки"),
    [presets, save] = saved<
      Record<
        string,
        { filter: string; project: string; q: string; sort: string }
      >
    >(type + "Filters", {});
  const rows = s.data
    .filter(
      (r) =>
        r.type === type &&
        (!project || r.project === project) &&
        [r.title, r.body, r.tags, r.priority]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()) &&
        (filter === "Все" ||
          (filter === "Завершённые" && r.done) ||
          (!r.done &&
            ((filter === "Сегодня" && r.date === day()) ||
              (filter === "Предстоящие" && r.date > day()) ||
              (filter === "Просроченные" && r.date && r.date < day()) ||
              (filter === "Входящие" && !r.project)))),
    )
    .sort((a, b) => {
      const key = (r: R) =>
        sort === "Название"
          ? r.title
          : sort === "Приоритет"
            ? r.priority || "яя"
            : (r.date || "9999") + r.time;
      return key(a).localeCompare(key(b), "ru");
    });
  const groups = new Map<string, R[]>();
  for (const r of rows) {
    const key =
      group === "Приоритет"
        ? r.priority || "Без приоритета"
        : group === "Проект"
          ? r.project
            ? s.title(r.project)
            : "Без проекта"
          : group === "Срок"
            ? r.date || "Без срока"
            : "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  function move(r: R, x: string) {
    s.update(r, { status: x, done: x === states[2] });
  }
  function progress(r: R) {
    const t = s.data.filter((x) => x.type === "tasks" && x.project === r.id);
    return (
      <ProgressBar value={t.filter((x) => x.done).length / (t.length || 1)} />
    );
  }
  return (
    <>
      <div className="heading">
        <h1>{s.title(type)}</h1>
        <small>{rows.length}</small>
        <i />
        <Button className="primary" onClick={() => s.add(type, project)}>
          <Plus />
          Добавить
        </Button>
      </div>
      <div className="bar">
        <Tabs
          values={[
            "Список",
            "Таблица",
            ...(alarms ? [] : ["Kanban"]),
            ...(projects ? ["Дорожная карта"] : []),
          ]}
          value={view}
          onChange={V}
        />
        <i />
        <SearchInput
          value={q}
          placeholder="Поиск и теги"
          onChange={(e) => Q(e.target.value)}
        />
        <select
          aria-label="Сортировка"
          value={sort}
          onChange={(e) => S(e.target.value)}
        >
          {["Срок", "Название", "Приоритет"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {!projects && (
        <div className="bar">
          <Tabs
            values={[
              "Все",
              "Входящие",
              "Сегодня",
              "Предстоящие",
              "Просроченные",
              "Завершённые",
            ]}
            value={filter}
            onChange={F}
          />
          <select value={project} onChange={(e) => P(e.target.value)}>
            <option value="">Все проекты</option>
            {s.data
              .filter((x) => x.type === "projects")
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
          </select>
        </div>
      )}
      {task && (
        <div className="bar">
          {view === "Список" && (
            <select
              aria-label="Группировка"
              value={group}
              onChange={(e) => G(e.target.value)}
            >
              {["Без группировки", "Приоритет", "Проект", "Срок"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          )}
          <Button
            onClick={() => {
              const name = prompt("Название фильтра")?.trim();
              if (name)
                save({ ...presets, [name]: { filter, project, q, sort } });
            }}
          >
            Сохранить фильтр
          </Button>
          {Object.entries(presets).map(([name, value]) => (
            <Button
              key={name}
              onContextMenu={(e) => {
                e.preventDefault();
                if (confirm("Удалить фильтр?"))
                  save(
                    Object.fromEntries(
                      Object.entries(presets).filter(([x]) => x !== name),
                    ),
                  );
              }}
              onClick={() => {
                F(value.filter);
                Q(value.q);
                P(value.project);
                S(value.sort);
              }}
            >
              {name}
            </Button>
          ))}
        </div>
      )}
      {alarms && (
        <div className="bar">
          <Button
            onClick={async () => {
              if ("Notification" in window)
                alert(await Notification.requestPermission());
              else alert("Системные уведомления недоступны");
            }}
          >
            <Bell />
            Разрешить системные уведомления
          </Button>
          <small>
            Проверка при открытом приложении ·{" "}
            {Intl.DateTimeFormat().resolvedOptions().timeZone}
          </small>
        </div>
      )}
      {view === "Дорожная карта" ? (
        <div className="road">
          {[...rows]
            .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"))
            .map((r) => (
              <div key={r.id} className="tile">
                <time>{r.date || "Без срока"}</time>
                <h3>
                  <Button onClick={() => s.open(r.id)}>{s.title(r.id)}</Button>
                  {r.milestone}
                </h3>
                {progress(r)}
              </div>
            ))}
        </div>
      ) : view === "Список" && alarms ? (
        <Rows rows={rows} />
      ) : view === "Список" && !alarms ? (
        <>
          {!rows.length && <p>Нет записей</p>}
          {Array.from(groups, ([title, records]) => (
            <div className="listGroup" key={title}>
              {title && <h3>{title}</h3>}
              <Rows rows={records} />
            </div>
          ))}
        </>
      ) : view === "Kanban" ? (
        <div className="board">
          {states.map((x) => (
            <section
              key={x}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const r = s.get(e.dataTransfer.getData("text/plain"));
                if (r?.type === type) move(r, x);
              }}
            >
              <h3>{x}</h3>
              {rows
                .filter(
                  (r) => (r.done ? states[2] : r.status || states[0]) === x,
                )
                .map((r) => (
                  <div
                    key={r.id}
                    className="tile"
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", r.id)
                    }
                  >
                    <Button onClick={() => s.open(r.id)}>
                      {s.title(r.id)}
                    </Button>
                    <small>
                      {r.date} {r.priority}
                    </small>
                    {projects && progress(r)}
                  </div>
                ))}
            </section>
          ))}
        </div>
      ) : (
        <>
          {!!selected.length && (
            <Button
              onClick={() => {
                rows
                  .filter((r) => selected.includes(r.id))
                  .forEach((r) => move(r, states[2]));
                select([]);
              }}
            >
              Завершить выбранные
            </Button>
          )}
          <DataTable
            columns={[
              "",
              "Название",
              projects ? "Этап" : "Проект",
              "Срок",
              alarms ? "Повторить" : projects ? "Прогресс" : "Приоритет",
              "Статус",
            ]}
          >
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <Checkbox
                    checked={selected.includes(r.id)}
                    onChange={() =>
                      select(
                        selected.includes(r.id)
                          ? selected.filter((x) => x !== r.id)
                          : [...selected, r.id],
                      )
                    }
                  />
                </td>
                <td>
                  <Button onClick={() => s.open(r.id)}>{s.title(r.id)}</Button>
                </td>
                <td>
                  {projects
                    ? r.milestone
                    : r.project
                      ? s.title(r.project)
                      : "—"}
                </td>
                <td>
                  {alarms && r.alarm
                    ? r.alarm.replace("T", " ")
                    : r.date + " " + r.time}
                </td>
                <td>
                  {projects ? (
                    progress(r)
                  ) : alarms ? (
                    <Button
                      onClick={() => {
                        const d = new Date(Date.now() + 600000);
                        s.update(r, {
                          alarm: dateOf(d) + "T" + timeOf(d),
                          fired: "",
                          done: false,
                        });
                      }}
                    >
                      +10 мин
                    </Button>
                  ) : (
                    r.priority
                  )}
                </td>
                <td>
                  <Button
                    onClick={() => move(r, r.done ? states[0] : states[2])}
                  >
                    {r.done ? states[2] : r.status || states[0]}
                  </Button>
                </td>
              </tr>
            ))}
          </DataTable>
        </>
      )}
    </>
  );
}
export function Alarms() {
  const s = useStudio();
  useEffect(() => {
    function check() {
      for (const r of s.data) {
        const when =
          r.alarm ||
          (r.type === "reminders" && r.date && r.title
            ? r.date + "T" + (r.time || "09:00")
            : "");
        if (
          !when ||
          r.done ||
          r.fired === when ||
          Date.parse(when) > Date.now() ||
          !Number.isFinite(Date.parse(when))
        )
          continue;
        let next = when;
        if (r.repeat && r.type !== "tasks") {
          do {
            next = advance(next.slice(0, 10), r.repeat) + next.slice(10);
          } while (Date.parse(next) <= Date.now());
        }
        s.setData((data) =>
          data.map((t) =>
            t.id === r.id ? { ...t, fired: when, alarm: next } : t,
          ),
        );
        s.notify("Напоминание • " + r.title);
        s.D(160);
        if ("Notification" in window && Notification.permission === "granted") {
          try {
            new Notification(r.title).onclick = () => s.open(r.id);
          } catch (err) {
            console.warn(err);
          }
        }
      }
    }
    check();
    const timer = setInterval(check, 15000);
    return () => clearInterval(timer);
  }, [s.data]);
  return null;
}
export function ThemeSettings({ q }: { q: string }) {
  const s = useStudio();
  const tokens =
    "bg panel rail card line fg muted accent active hover warn orange warm ok bad action paper"
      .split(" ")
      .map((x) => "--" + x);
  const sections = [
    [
      "Цветовая тема",
      <div className="bar">
        <select
          value={s.mode}
          onChange={(e) => {
            s.setMode(e.target.value);
            s.setCustom({});
          }}
        >
          <option value="light">Arctic Light</option>
          <option value="dark">Arctic Dark</option>
          <option value="system">System</option>
        </select>
        <Button onClick={() => s.open("kit")}>UI Kit</Button>
        <Button
          onClick={() => {
            const css = getComputedStyle(document.querySelector(".shell")!);
            download(
              "theme.json",
              JSON.stringify(
                Object.fromEntries(
                  tokens.map((x) => [x, css.getPropertyValue(x).trim()]),
                ),
              ),
            );
          }}
        >
          Экспорт темы
        </Button>
        Импорт темы
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            try {
              const file = e.target.files?.[0];
              if (!file) return;
              const t = JSON.parse(await file.text());
              if (
                !Object.keys(t).length ||
                Object.entries(t).some(
                  ([k, v]) =>
                    !tokens.includes(k) ||
                    typeof v !== "string" ||
                    !/^#[a-f0-9]{6}$/i.test(v),
                )
              )
                throw Error();
              s.setCustom(t);
            } catch {
              alert("Некорректная тема");
            }
          }}
        />
      </div>,
    ],
    [
      "Модули и рабочее пространство",
      <>
        {[
          ...s.order,
          ...modules.map((x) => x.id).filter((x) => !s.order.includes(x)),
        ].map((id) => (
          <div key={id} className="bar">
            <Checkbox
              checked={s.order.includes(id)}
              onChange={() =>
                s.reorder(
                  s.order.includes(id)
                    ? s.order.filter((x) => x !== id)
                    : [...s.order, id],
                )
              }
            />
            {s.title(id)}
            <IconButton
              title="В начало"
              onClick={() =>
                s.reorder([id, ...s.order.filter((x) => x !== id)])
              }
            >
              <ArrowUp />
            </IconButton>
          </div>
        ))}
      </>,
    ],
  ] as const;
  return (
    <>
      {sections
        .filter(([k]) => k.toLowerCase().includes(q.toLowerCase()))
        .map(([k, v]) => (
          <div key={k}>
            <h3>{k}</h3>
            {v}
          </div>
        ))}
    </>
  );
}
