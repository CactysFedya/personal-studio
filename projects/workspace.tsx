import { useState } from "react";
import { Star, Ellipsis, RefreshCw, Plus } from "lucide-react";
import { useStudio, saved } from "../workbench/controller";
import { Rows, popup } from "../workbench/rows";
import { Tabs, Button } from "../ui";
import { day, type RecordItem as R } from "../model";
import { MarkdownEditor, MarkdownView } from "./markdown";
import { linked, path } from "./links";
import { Glyph } from "./tree";
import { Planner } from "../modules/planner";
import { Participants, Technical, Journal } from "../integrations/views";
import { repoId } from "../integrations/store";
function Attach({ r, type }: { r: R; type: string }) {
  const s = useStudio(),
    [q, Q] = useState("");
  const items = s.data.filter(
    (x) =>
      x.type === type &&
      (type !== "repos" ||
        !x.id.startsWith("github:") ||
        x.meta?.kind === "repository") &&
      x.title.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <details>
      <summary>Управление связями · {s.title(type)}</summary>
      <input
        placeholder="Найти запись"
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
      <div className="linkList">
        {items.map((x) => {
          const direct = x.project === r.id,
            attached = r.links?.includes(x.id);
          return (
            <label key={x.id}>
              <input
                type="checkbox"
                checked={!!linked(r, x)}
                disabled={!direct && !attached && !!linked(r, x)}
                onChange={(e) => {
                  const links = (r.links || []).filter((id) => id !== x.id);
                  if (e.target.checked) links.push(x.id);
                  if (direct) s.update(x, { project: "" });
                  s.update(r, { links });
                }}
              />
              {x.title}
            </label>
          );
        })}
      </div>
    </details>
  );
}
export function ProjectWorkspace({ r }: { r: R }) {
  const s = useStudio(),
    [tab, T] = saved("projectTab:" + r.id, "Обзор"),
    [description, D] = saved("description:" + r.id, "Локальное"),
    [readme, select] = useState("");
  const items = s.data.filter((x) => linked(r, x)),
    rows = (type: string) => items.filter((x) => x.type === type);
  const repos = s.git.repos.filter((x) => r.links?.includes(repoId(x.id))),
    ids = repos.map((x) => x.id);
  const remote = s.git.rows.filter((x) => ids.includes(x.repo) && !x.stale),
    files = remote.filter((x) => x.kind === "readme"),
    file = files.find((x) => x.repo === readme) || files[0];
  const tasks = rows("tasks"),
    open = tasks.filter((x) => !x.done),
    people = s.data.filter(
      (p) =>
        p.type === "people" &&
        (linked(r, p) ||
          tasks.some(
            (t) =>
              t.person === p.id ||
              t.meta?.participants?.split(",").includes(p.id),
          )),
    );
  const type = (
    { Люди: "people", Документы: "documents", Заметки: "notes" } as Record<
      string,
      string
    >
  )[tab];
  return (
    <div className="projectPage">
      <small>
        {path(s.data, r)} · {r.done ? "Архив" : r.status || "В очереди"} ·{" "}
        {r.meta?.modified?.slice(0, 10) || "—"}
      </small>
      <div className="heading">
        <Glyph r={r} />
        <h1>{r.title}</h1>
        <i />
        <Button className="primary" onClick={() => s.add("tasks", r.id)}>
          <Plus />
          Задача
        </Button>
        {!!repos.length && (
          <button
            title="Синхронизировать"
            disabled={!!s.git.busy}
            onClick={() => repos.forEach((x) => void s.git.sync(x.id))}
          >
            <RefreshCw />
          </button>
        )}
        <button
          title="Избранное"
          onClick={() => s.update(r, { star: !r.star })}
        >
          <Star fill={r.star ? "currentColor" : "none"} />
        </button>
        <Button onClick={() => s.showProps(r.id)}>Свойства</Button>
        <button title="Меню проекта" onClick={(e) => popup(e, r.id, s)}>
          <Ellipsis />
        </button>
      </div>
      <div className="bar">
        {repos.map((x) => (
          <button key={x.id} onClick={() => s.open(repoId(x.id))}>
            {x.full_name} ·{" "}
            {x.error ? "Ошибка" : x.updated?.slice(0, 10) || "Не загружен"}
          </button>
        ))}
      </div>
      <Tabs
        values={[
          "Обзор",
          "Задачи",
          "Разработка",
          "Люди",
          "Документы",
          "Заметки",
          "Активность",
        ]}
        value={tab}
        onChange={T}
      />
      {tab === "Обзор" && (
        <>
          <div className="bar metrics">
            {Object.entries({
              Открыто: open.length,
              Выполнено: tasks.length - open.length,
              Просрочено: open.filter((x) => x.date && x.date < day()).length,
              Участники: people.length,
              "Открытые PR":
                repos.length &&
                repos.every(
                  (x) =>
                    x.updated &&
                    !x.error &&
                    x.settings.categories?.includes("pulls"),
                )
                  ? remote.filter(
                      (x) => x.kind === "pulls" && x.state === "open",
                    ).length
                  : "—",
              Этап: r.milestone || "—",
            }).map(([k, v]) => (
              <span key={k}>
                <strong>{v}</strong>
                {k}
              </span>
            ))}
          </div>
          {repos.map((x) => (
            <p key={x.id}>
              {x.full_name} · {x.default_branch} · Коммит{" "}
              {remote
                .find((y) => y.repo === x.id && y.kind === "commits")
                ?.sha?.slice(0, 8) || "—"}{" "}
              · CI{" "}
              {remote.find((y) => y.repo === x.id && y.kind === "runs")
                ?.conclusion || "—"}
            </p>
          ))}
          {file && (
            <div className="bar">
              <Tabs
                values={["Локальное", "README", "Оба"]}
                value={description}
                onChange={D}
              />
              {files.length > 1 && (
                <select
                  value={file.repo}
                  onChange={(e) => select(e.target.value)}
                >
                  {files.map((f) => (
                    <option key={f.repo} value={f.repo}>
                      {s.title(repoId(f.repo))}
                    </option>
                  ))}
                </select>
              )}
              <Button
                onClick={() => {
                  if (
                    !r.body ||
                    confirm("Заменить локальное описание копией README?")
                  )
                    s.update(r, { body: file.body });
                }}
              >
                Копировать README
              </Button>
            </div>
          )}
          {(!file || description !== "README") && <MarkdownEditor r={r} />}
          {file && description !== "Локальное" && (
            <MarkdownView text={file.body || ""} base={file.url} />
          )}
          <h3>Ближайшие задачи</h3>
          <Rows
            rows={open
              .filter((x) => x.date)
              .sort((a, b) => a.date.localeCompare(b.date))
              .slice(0, 5)}
          />
          <details>
            <summary>Связанные материалы и подпроекты</summary>
            <Button
              onClick={() =>
                s.add("projects", "", undefined, {
                  parent: r.id,
                  folder: r.folder,
                })
              }
            >
              Подпроект
            </Button>
            <Rows
              rows={s.data.filter(
                (x) =>
                  x.parent === r.id ||
                  (linked(r, x) &&
                    ["mail", "calendar", "ideas", "reminders"].includes(
                      x.type,
                    )),
              )}
            />
          </details>
        </>
      )}
      {tab === "Задачи" && (
        <>
          <Attach r={r} type="tasks" />
          <Planner type="tasks" scope={r} />
        </>
      )}
      {tab === "Разработка" && (
        <>
          <Attach r={r} type="repos" />
          <Button onClick={() => s.open("repos")}>Все репозитории</Button>
          <Rows
            rows={rows("repos").filter((x) => !x.id.startsWith("github:"))}
          />
          {!!repos.length && <Technical repos={repos} scope={r.id} />}
        </>
      )}
      {type && (
        <>
          <Attach r={r} type={type} />
          <Button
            onClick={() =>
              type === "documents" ? s.open("documents") : s.add(type, r.id)
            }
          >
            {type === "documents"
              ? "Открыть документы"
              : type === "people"
                ? "Новый контакт"
                : "Новая заметка"}
          </Button>
          <Rows rows={type === "people" ? people : rows(type)} />
          {type === "people" && <Participants rows={remote} />}
          {type === "documents" && (
            <Rows
              rows={rows("repos").filter((x) =>
                ["document", "readme"].includes(x.meta?.kind || ""),
              )}
            />
          )}
        </>
      )}
      {tab === "Активность" && (
        <>
          <Journal ids={ids} />
          {[r, ...items].flatMap(
            (x) =>
              x.history?.map((h, i) => (
                <p key={x.id + i}>
                  {h} · {x.title}
                </p>
              )) || [],
          )}
        </>
      )}
    </div>
  );
}
