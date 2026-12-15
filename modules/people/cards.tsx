import { useStudio, saved } from "../../workbench/controller";
import { Rows } from "../../workbench/rows";
import { linked as isLinked } from "../../projects/links";
import { Button, Tabs, SearchInput, DataTable } from "../../ui";
import { Plus } from "lucide-react";
import { moduleFor } from "../../workbench/registry";
import { ProjectList } from "../projects/list";
import { Title, Meta, Description, Lines, History, type Props } from "../shared/record-fields";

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
