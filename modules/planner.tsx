import { useState } from "react";
import { useStudio, saved } from "../workbench/controller";
import { Rows } from "../workbench/rows";
import { day, item, type RecordItem as R } from "../model";
import {
  Button,
  Tabs,
  SearchInput,
  DataTable,
  ProgressBar,
  Checkbox,
} from "../ui";
import { Plus } from "lucide-react";
import { states } from "./dates";
import { ProjectList } from "./cards";
export function Planner({ type }: { type: string }) {
  const s = useStudio(),
    [view, V] = saved(type + "View", "Список"),
    [selected, select] = useState<string[]>([]),
    [text, setText] = useState(""),
    q = s.filters[type + "Search"] || "",
    Q = (v: string) => s.filter(type + "Search", v),
    sort = s.filters[type + "Sort"] || "Срок",
    S = (v: string) => s.filter(type + "Sort", v),
    choice = s.filters[type] || "Все",
    project = choice.startsWith("p:") ? choice.slice(2) : "",
    filter = project || choice.startsWith("#") ? "Все" : choice;
  const task = type === "tasks",
    projects = type === "projects";
  const [group, G] = saved(type + "Group", "Без группировки"),
    { presets, save } = s;
  const createDate =
    choice === "Предстоящие" ? day(1) : /^\d{4}-/.test(choice) ? choice : day();
  const rows = s.data
    .filter(
      (r) =>
        r.type === type &&
        (!task || !project || r.project === project) &&
        (!task ||
          !choice.startsWith("#") ||
          r.tags?.split(/[, ]+/).includes(choice.slice(1))) &&
        [r.title, r.body, r.tags, r.priority]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()) &&
        (projects
          ? choice === "Архив"
            ? r.done
            : choice === "Избранное"
              ? r.star
              : choice.startsWith("#")
                ? r.tags?.includes(choice.slice(1))
                : choice === "Активные"
                  ? !r.done
                  : true
          : (/^\d{4}-/.test(filter) && r.date === filter) ||
            filter === "Все" ||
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
        <small>
          {/^\d{4}-/.test(choice) ? choice + " · " : ""}
          {rows.length}
        </small>
        <i />
        <Button
          className="primary"
          onClick={() =>
            s.add(
              type,
              project,
              task ? createDate : undefined,
              choice.startsWith("#") ? { tags: choice.slice(1) } : {},
            )
          }
        >
          <Plus />
          {task ? "Новая задача" : "Новый проект"}
        </Button>
      </div>
      <div className="bar">
        <Tabs
          values={[
            "Список",
            "Таблица",
            "Kanban",
            ...(projects ? ["Дорожная карта"] : []),
          ]}
          value={view}
          onChange={V}
        />
        <i />
        {task && view === "Список" && (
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
      {task && (
        <form
          className="bar quick"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            const r = item("tasks", text.trim(), project);
            r.date = createDate;
            if (choice.startsWith("#")) r.tags = choice.slice(1);
            s.createTask(r);
            setText("");

            if (["Просроченные", "Завершённые"].includes(choice))
              s.navigate(type, "Все");
            Q("");
          }}
        >
          <Plus />
          <input
            placeholder="Быстрый ввод задачи"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button disabled={!text.trim()}>Добавить</button>
        </form>
      )}
      {view === "Дорожная карта" ? (
        <div className="road">
          {[...rows]
            .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"))
            .map((r) => (
              <div key={r.id} className="tile">
                <time>{r.date || "Без срока"}</time>
                <h3>
                  <Button
                    onClick={() =>
                      task ? s.inspect(r.id, type) : s.open(r.id)
                    }
                    onDoubleClick={() => s.open(r.id)}
                  >
                    {s.title(r.id)}
                  </Button>
                  {r.milestone}
                </h3>
                {progress(r)}
              </div>
            ))}
        </div>
      ) : view === "Список" && projects ? (
        <ProjectList rows={rows} />
      ) : view === "Список" ? (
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
                    <Button
                      onClick={() =>
                        task ? s.inspect(r.id, type) : s.open(r.id)
                      }
                      onDoubleClick={() => s.open(r.id)}
                    >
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
              projects ? "Прогресс" : "Приоритет",
              "Статус",
              ...(projects ? ["Участник", "Открытые задачи"] : []),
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
                  <Button
                    onClick={() =>
                      task ? s.inspect(r.id, type) : s.open(r.id)
                    }
                    onDoubleClick={() => s.open(r.id)}
                  >
                    {s.title(r.id)}
                  </Button>
                </td>
                <td>
                  {projects
                    ? r.milestone
                    : r.project
                      ? s.title(r.project)
                      : "—"}
                </td>
                <td>{r.date + " " + r.time}</td>
                <td>{projects ? progress(r) : r.priority}</td>
                <td>
                  <Button
                    onClick={() => move(r, r.done ? states[0] : states[2])}
                  >
                    {r.done ? states[2] : r.status || states[0]}
                  </Button>
                </td>
                {projects && (
                  <>
                    <td>{s.get(r.person || "")?.title || "—"}</td>
                    <td>
                      {
                        s.data.filter(
                          (x) =>
                            x.type === "tasks" && x.project === r.id && !x.done,
                        ).length
                      }
                    </td>
                  </>
                )}
              </tr>
            ))}
          </DataTable>
        </>
      )}
    </>
  );
}
