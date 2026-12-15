import { Remote } from "../integrations/views";
import { linked as isLinked } from "../projects/links";
import { useState } from "react";
import { useStudio, saved } from "../workbench/controller";
import { Rows } from "../workbench/rows";
import { day, type RecordItem as R } from "../model";
import {
  Button,
  IconButton,
  Tabs,
  SearchInput,
  DataTable,
  ProgressBar,
  Checkbox,
} from "../ui";
import {
  Plus,
  Bell,
  Star,
  Trash2,
  SlidersHorizontal,
  Check,
} from "lucide-react";
import { Attachments } from "./properties";
import { moduleFor } from "../workbench/registry";
import { dateOf, timeOf } from "./dates";
export type Props = { r: R };
export function Title({ r }: Props) {
  const s = useStudio();
  return (
    <>
      <div className="bar crumb">
        {s.title(r.type)}
        <i />
        <IconButton
          title="Избранное"
          onClick={() => s.update(r, { star: !r.star })}
        >
          <Star fill={r.star ? "currentColor" : "none"} />
        </IconButton>
        <IconButton
          title="Параметры записи"
          onClick={() => (s.right ? s.inspect(r.id, r.id) : s.showProps(r.id))}
        >
          <SlidersHorizontal />
        </IconButton>
        <IconButton title="Удалить" onClick={() => s.remove(r.id)}>
          <Trash2 />
        </IconButton>
      </div>
      <input
        className="objectTitle"
        aria-label="Название"
        autoFocus={!r.title}
        placeholder="Название"
        value={r.title}
        onChange={(e) => s.update(r, { title: e.target.value })}
      />
    </>
  );
}
export function Meta({ r, fields }: { r: R; fields: Record<string, string> }) {
  const s = useStudio();
  return (
    <div className="fields">
      {Object.entries(fields).map(([k, name]) => (
        <span key={k}>
          {name}
          <input
            aria-label={name}
            value={r.meta?.[k] || ""}
            onChange={(e) =>
              s.update(r, { meta: { ...r.meta, [k]: e.target.value } })
            }
          />
        </span>
      ))}
    </div>
  );
}
export function Description({ r }: Props) {
  const s = useStudio(),
    key = r.type === "calendar" ? "details" : "body";
  return (
    <textarea
      aria-label="Описание"
      placeholder="Описание"
      value={r[key] || ""}
      onChange={(e) => s.update(r, { [key]: e.target.value })}
    />
  );
}
function Lines({
  r,
  field,
  title,
}: Props & { field: "comments" | "checklist"; title: string }) {
  const s = useStudio(),
    [text, set] = useState(""),
    list = r[field]?.split("\n") || [],
    check = field === "checklist";
  const write = (items: string[]) => s.update(r, { [field]: items.join("\n") });
  return (
    <>
      <h3>{title}</h3>
      {list.map((line, i) => {
        const checked = check && line.startsWith("[x] "),
          edit = (v: string) => write(list.map((x, j) => (i === j ? v : x)));
        return (
          <div key={i} className="bar line">
            {check && (
              <Checkbox
                aria-label="Отметить"
                checked={checked}
                onChange={() => edit(checked ? line.slice(4) : "[x] " + line)}
              />
            )}
            <input
              aria-label={title + " " + (i + 1)}
              value={checked ? line.slice(4) : line}
              onChange={(e) => edit((checked ? "[x] " : "") + e.target.value)}
            />
            <button
              title="Убрать"
              onClick={() => write(list.filter((_, j) => i !== j))}
            >
              <Trash2 />
            </button>
          </div>
        );
      })}
      <form
        className="bar line"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) {
            write([...list, text.trim()]);
            set("");
          }
        }}
      >
        <input
          placeholder={check ? "Новый пункт" : "Добавить комментарий"}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <button disabled={!text.trim()}>
          <Plus />
        </button>
      </form>
    </>
  );
}
function History({ r }: Props) {
  return (
    <details>
      <summary>История изменений</summary>
      {r.history?.map((x, i) => <p key={i}>{x}</p>) || <p>Изменений нет</p>}
    </details>
  );
}
function Complete({ r }: Props) {
  const s = useStudio();
  return (
    <button className="primary" onClick={() => s.update(r, { done: !r.done })}>
      <Check />
      {r.done ? "Вернуть в работу" : "Завершить"}
    </button>
  );
}
export function TaskCard({ r }: Props) {
  const s = useStudio();
  return (
    <div className="record">
      {r.id.startsWith("github:") ? (
        <Remote r={r} />
      ) : (
        <>
          <Title r={r} />
          <Complete r={r} />
          <Description r={r} />
        </>
      )}
      <Lines r={r} field="checklist" title="Чек-лист" />
      <h3>
        Подзадачи
        <i />
        <Button
          onClick={() => s.add("tasks", r.project, r.date, { parent: r.id })}
        >
          <Plus />
          Подзадача
        </Button>
      </h3>
      <Rows rows={s.data.filter((x) => x.parent === r.id)} />
      <Lines r={r} field="comments" title="Комментарии" />
      <Attachments r={r} />
      <History r={r} />
    </div>
  );
}
export function EventCard({ r }: Props) {
  const s = useStudio();
  return (
    <div className="record">
      <Title r={r} />
      <p>
        {r.date} · {r.allDay ? "Весь день" : r.time + " – " + r.body} ·{" "}
        {r.place}
      </p>
      <Description r={r} />
      <button
        onClick={() =>
          s.add("tasks", r.project, r.date, {
            title: r.title,
            link: r.id,
            time: r.time,
          })
        }
      >
        <Plus />
        Создать задачу
      </button>
      <Rows rows={s.data.filter((t) => t.link === r.id)} />
      <History r={r} />
    </div>
  );
}
export function ProjectList({ rows }: { rows: R[] }) {
  const s = useStudio();
  return (
    <div className="projects">
      {rows.map((r) => {
        const linked = s.data.filter((t) => isLinked(r, t)),
          tasks = linked.filter((t) => t.type === "tasks"),
          open = tasks.filter((t) => !t.done).length;
        return (
          <button className="tile" key={r.id} onClick={() => s.open(r.id)}>
            <h3>
              <span style={{ color: r.color }}>●</span>
              {s.title(r.id)}
            </h3>
            <p>
              {r.done ? "Готово" : r.status || "В очереди"} ·{" "}
              {r.date || "Без срока"}
            </p>
            <ProgressBar value={tasks.length ? 1 - open / tasks.length : 0} />
            <small>
              Открыто {open} из {tasks.length} ·{" "}
              {linked
                .filter((t) => t.type === "people")
                .map((x) => x.title)
                .join(", ") ||
                s.get(r.person || "")?.title ||
                "Нет участников"}
            </small>
          </button>
        );
      })}
      {!rows.length && <p>Нет проектов</p>}
    </div>
  );
}
const types: Record<string, string> = {
  Встречи: "calendar",
  Проекты: "projects",
  Задачи: "tasks",
  Люди: "people",
  Документы: "documents",
  Заметки: "notes",
  Переписка: "mail",
  Репозитории: "repos",
};
function Related({ r, person }: Props & { person: boolean }) {
  const s = useStudio(),
    [tab, T] = saved("inner:" + r.id, "Обзор");
  const linked = s.data.filter(
    (t) =>
      t.link === r.id ||
      r.link === t.id ||
      (person
        ? t.person === r.id ||
          t.meta?.participants?.split(",").includes(r.id) ||
          t.id === r.project ||
          (t.type === "projects" && isLinked(t, r))
        : t.project === r.id || t.id === r.person),
  );
  const tasks = linked.filter((t) => t.type === "tasks");
  const add = (type: string) =>
    s.add(
      type,
      person ? r.project : r.id,
      undefined,
      person ? { person: r.id } : {},
    );
  const kind = types[tab];
  return (
    <div className="record">
      <Title r={r} />
      <div className="bar">
        <Button className="primary" onClick={() => add("tasks")}>
          <Plus />
          Создать задачу
        </Button>
        <Button onClick={() => add("reminders")}>Напомнить</Button>
        {!person && (
          <Button
            onClick={() => s.add("projects", "", undefined, { parent: r.id })}
          >
            Подпроект
          </Button>
        )}
      </div>
      <Tabs
        values={
          person
            ? [
                "Обзор",
                "Задачи",
                "ВКР и НИР",
                "Встречи",
                "Проекты",
                "Переписка",
                "Документы",
                "Репозитории",
                "История",
                "Заметки",
              ]
            : [
                "Обзор",
                "Задачи",
                "Дорожная карта",
                "Контрольные точки",
                "Люди",
                "Заметки",
                "Документы",
                "Репозитории",
                "Активность",
              ]
        }
        value={tab}
        onChange={T}
      />
      {tab === "Обзор" ? (
        <>
          {person ? (
            <Meta
              r={r}
              fields={{
                group: "Группа или организация",
                position: "Должность",
                result: "Результаты работы",
              }}
            />
          ) : (
            <ProjectList rows={[r]} />
          )}
          <Description r={r} />
          <h3>Связанные записи</h3>
          <Rows rows={linked} />
        </>
      ) : tab === "ВКР и НИР" ? (
        <>
          <Meta
            r={r}
            fields={{ thesis: "Тема ВКР", research: "Направление НИР" }}
          />
          <Rows rows={tasks} />
        </>
      ) : tab === "История" || tab === "Активность" ? (
        <>
          <Lines
            r={r}
            field="comments"
            title={person ? "Консультации и встречи" : "Журнал проекта"}
          />
          <History r={r} />
          {linked
            .filter((t) => t.history?.length)
            .map((t) => (
              <p key={t.id}>
                {t.title} · {t.history![0]}
              </p>
            ))}
        </>
      ) : tab === "Дорожная карта" ? (
        <Rows
          rows={[...tasks, ...s.data.filter((t) => t.parent === r.id)].sort(
            (a, b) => a.date.localeCompare(b.date),
          )}
        />
      ) : tab === "Контрольные точки" ? (
        <Lines r={r} field="checklist" title={r.milestone || "Этапы"} />
      ) : (
        <>
          {kind === "calendar" && (
            <Button onClick={() => add("calendar")}>Назначить встречу</Button>
          )}
          {kind === "notes" && (
            <button onClick={() => add(kind)}>Создать заметку</button>
          )}
          {moduleFor(kind)?.ready === false ? (
            <p>Интеграция не подключена</p>
          ) : (
            <Rows rows={linked.filter((t) => t.type === kind)} />
          )}
        </>
      )}
    </div>
  );
}
export function ProjectCard({ r }: Props) {
  return <Related r={r} person={false} />;
}
export function PersonCard({ r }: Props) {
  return <Related r={r} person />;
}
export function People() {
  const s = useStudio(),
    f = s.filters.people || "Все",
    [q, Q] = saved("peopleSearch", "");
  const rows = s.data.filter(
    (r) =>
      r.type === "people" &&
      (f === "Все" ||
        [...(r.meta?.role || "Контакт").split(/,\s*/), r.meta?.group].includes(
          f,
        )) &&
      [r.title, r.meta?.contact, r.meta?.group]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="heading">
        <h1>Люди</h1>
        <i />
        <SearchInput
          placeholder="Поиск контактов"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <button
          className="primary"
          onClick={() =>
            s.add("people", "", undefined, {
              meta:
                f === "Все"
                  ? {}
                  : s.data.some(
                        (x) => x.type === "people" && x.meta?.group === f,
                      )
                    ? { group: f }
                    : { role: f },
            })
          }
        >
          <Plus />
          Контакт
        </button>
      </div>
      <DataTable
        columns={[
          "Имя",
          "Категория",
          "Группа",
          "Проект",
          "Задачи",
          "Встреча",
          "Срок",
        ]}
      >
        {rows.map((r) => {
          const t = s.data.filter(
            (x) => x.type === "tasks" && x.person === r.id && !x.done,
          );
          return (
            <tr key={r.id} onClick={() => s.open(r.id)}>
              <td>
                <button>{s.title(r.id)}</button>
              </td>
              <td>{r.meta?.role || "Контакт"}</td>
              <td>{r.meta?.group || "—"}</td>
              <td>{s.get(r.project)?.title || "—"}</td>
              <td>{t.length}</td>
              <td>{r.comments?.split("\n").at(-1) || "—"}</td>
              <td>
                {t
                  .map((x) => x.date)
                  .filter(Boolean)
                  .sort()[0] || "—"}
              </td>
            </tr>
          );
        })}
      </DataTable>
      {!rows.length && <p>Нет подходящих контактов</p>}
    </>
  );
}
export function ReminderCard({ r }: Props) {
  const s = useStudio();
  return (
    <div className="record">
      <Title r={r} />
      <p>{r.alarm?.replace("T", " ") || r.date + " " + r.time}</p>
      <Complete r={r} />
      <Description r={r} />
      {s.get(r.link || "") && (
        <button onClick={() => s.open(r.link!)}>Открыть источник</button>
      )}
    </div>
  );
}
export function Timeline() {
  const s = useStudio(),
    f = s.filters.reminders || "Все",
    when = (r: R) => r.alarm || r.date + "T" + (r.time || "09:00");
  const rows = s.data
    .filter(
      (r) =>
        r.type === "reminders" &&
        (f === "Все" ||
          (f === "Завершённые" && r.done) ||
          (f === "Сработавшие" && r.fired) ||
          (!r.done &&
            ((f === "Сегодня" && when(r).startsWith(day())) ||
              (f === "Предстоящие" && Date.parse(when(r)) > Date.now()) ||
              (f === "Повторяющиеся" && r.repeat)))),
    )
    .sort((a, b) => when(a).localeCompare(when(b)));
  return (
    <>
      <div className="heading">
        <h1>Напоминания</h1>
        <i />
        <button
          onClick={async () =>
            alert(
              "Notification" in window
                ? await Notification.requestPermission()
                : "Недоступно",
            )
          }
        >
          <Bell />
          Уведомления ОС
        </button>
        <button className="primary" onClick={() => s.add("reminders")}>
          <Plus />
          Добавить
        </button>
      </div>
      <p>
        Проверка при открытом приложении ·{" "}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}
      </p>
      {rows.map((r) => (
        <div className="bar tile" key={r.id}>
          <time>{when(r).replace("T", " ")}</time>
          <button onClick={() => s.open(r.id)}>{s.title(r.id)}</button>
          <i />
          {r.link && <button onClick={() => s.open(r.link!)}>Источник</button>}
          <button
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
          </button>
          <Complete r={r} />
        </div>
      ))}
      {!rows.length && <p>Нет напоминаний</p>}
    </>
  );
}
export function Ideas() {
  const s = useStudio(),
    [view, V] = saved("ideaView", "Список"),
    f = s.filters.ideas || "Все",
    rows = s.data.filter(
      (x) =>
        x.type === "ideas" &&
        (f === "Все" ||
          f === "category:" + x.meta?.category ||
          (x.status || "Входящие") === f ||
          (f.startsWith("#") && x.tags?.includes(f.slice(1)))),
    );
  return (
    <>
      <div className="heading">
        <h1>Идеи</h1>
        <Tabs values={["Список", "Kanban"]} value={view} onChange={V} />
        <i />
        <button
          className="primary"
          onClick={() =>
            s.add("ideas", "", undefined, {
              meta: f.startsWith("category:") ? { category: f.slice(9) } : {},
              status:
                f === "Все" || f.startsWith("category:") || f.startsWith("#")
                  ? "Входящие"
                  : f,
            })
          }
        >
          <Plus />
          Идея
        </button>
      </div>
      {view === "Список" ? (
        <Rows rows={rows} />
      ) : (
        <div className="board">
          {moduleFor("ideas")!
            .filters!.slice(1)
            .map((x) => (
              <section key={x}>
                <h3>{x}</h3>
                <Rows
                  rows={rows.filter((r) => (r.status || "Входящие") === x)}
                />
              </section>
            ))}
        </div>
      )}
    </>
  );
}
export function IdeaCard({ r }: Props) {
  const s = useStudio();
  return (
    <div className="record">
      <Title r={r} />
      <Description r={r} />
      <Attachments r={r} />
      <div className="bar">
        {["tasks", "projects"].map((type) => (
          <button
            key={type}
            onClick={() =>
              s.add(type, type === "tasks" ? r.project : "", undefined, {
                title: r.title,
                body: r.body,
                link: r.id,
              })
            }
          >
            Создать {s.page(type)?.singular}
          </button>
        ))}
      </div>
      <Rows rows={s.data.filter((x) => x.link === r.id || r.link === x.id)} />
    </div>
  );
}
