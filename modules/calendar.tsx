import FullCalendar from "@fullcalendar/react";
import dayGrid from "@fullcalendar/daygrid";
import timeGrid from "@fullcalendar/timegrid";
import interaction from "@fullcalendar/interaction";
import multiMonth from "@fullcalendar/multimonth";
import list from "@fullcalendar/list";
import ru from "@fullcalendar/core/locales/ru";
import ICAL from "ical.js";
import { useEffect, useRef, useState } from "react";
import { useStudio, saved } from "../workbench/controller";
import { day, item, colors, type RecordItem as R } from "../model";
import { Button, IconButton, Tabs, SearchInput, Checkbox } from "../ui";
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Download,
  Upload,
  Ellipsis,
} from "lucide-react";
import {
  calendars,
  frequencies,
  dates,
  dateOf,
  timeOf,
  advance,
} from "./dates";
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
export function CalendarSide() {
  const s = useStudio(),
    { off, hideCalendar: hide, focus, focusDay: F } = s,
    [month, setMonth] = useState(focus.slice(0, 7));
  useEffect(() => setMonth(focus.slice(0, 7)), [focus]);
  const first = new Date(month + "-01T12:00"),
    monday = (first.getDay() + 6) % 7;
  function shift(n: number) {
    setMonth(
      dateOf(new Date(first.getFullYear(), first.getMonth() + n, 1, 12)).slice(
        0,
        7,
      ),
    );
  }
  return (
    <div className="calSide">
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
                s.open("calendar");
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
            style={{ accentColor: colors[i % colors.length] }}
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
  );
}
export function Agenda() {
  const s = useStudio(),
    ref = useRef<FullCalendar>(null),
    file = useRef<HTMLInputElement>(null);
  const [view, change] = saved("calView", "Месяц"),
    { off, hideCalendar: hide, focus, focusDay: F } = s,
    [query, Q] = useState(""),
    [showSide, setSide] = useState(false),
    [title, T] = useState(""),
    [more, setMore] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const api = () => ref.current!.getApi();
  const category = (r: R) =>
    r.type === "tasks"
      ? calendars[4]
      : r.type === "reminders"
        ? calendars[6]
        : r.meta?.kind === "work"
          ? calendars[5]
          : r.calendar || calendars[0];
  const rows = s.data
    .map((r) =>
      r.type === "reminders" && r.alarm
        ? { ...r, date: r.alarm.slice(0, 10), time: r.alarm.slice(11, 16) }
        : r,
    )
    .filter(
      (r) =>
        (r.type === "calendar" ||
          (["tasks", "reminders"].includes(r.type) && !r.done)) &&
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
  useEffect(() => {
    const cal = api();
    if (dateOf(cal.getDate()) !== focus) cal.gotoDate(focus);
  }, [focus]);
  return (
    <div className="agenda">
      <div className="calMain">
        <div className="bar">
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
          <div className="moreCal">
            <IconButton
              title="Действия календаря"
              onClick={() => setMore(!more)}
            >
              <Ellipsis />
            </IconButton>
            {more && (
              <div className="popup" onClick={() => setMore(false)}>
                <IconButton
                  title="Экспорт ICS"
                  onClick={() =>
                    exportCalendar(rows.filter((r) => r.type === "calendar"))
                  }
                >
                  <Download />
                  Экспорт ICS
                </IconButton>
                <IconButton
                  title="Импорт ICS"
                  onClick={() => file.current?.click()}
                >
                  <Upload />
                  Импорт ICS
                </IconButton>
              </div>
            )}
          </div>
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
            initialDate={focus}
            initialView={views[view]}
            slotEventOverlap={false}
            defaultTimedEventDuration="00:15:00"
            eventClassNames={({ event }) => {
              const r = s.get(event.id);
              return r?.type === "tasks"
                ? ["deadline"]
                : r?.type === "reminders"
                  ? ["deadline", "alarmEvent"]
                  : ["category" + (r ? calendars.indexOf(category(r)) : 0)];
            }}
            eventDidMount={({ el, event }) => {
              el.title = event.title;
            }}
            nowIndicator
            dayMaxEvents
            editable
            selectable
            scrollTime="08:00:00"
            datesSet={(info) => {
              T(info.view.title);
              const d = dateOf(info.view.calendar.getDate());
              F(d);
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
                        title:
                          (r.meta?.kind === "work"
                            ? "Интервал · "
                            : r.type === "reminders"
                              ? "Напомнить · "
                              : "") + (r.title || "Без названия"),
                        start: date + (all ? "" : "T" + r.time),
                        end: all
                          ? r.endDay
                            ? end
                            : undefined
                          : r.type === "calendar" && r.body
                            ? end + "T" + r.body
                            : undefined,
                        allDay: !!all,
                        color: colors[idx % colors.length],
                        textColor: "var(--fg)",
                        editable: !r.repeat && r.type !== "reminders",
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
