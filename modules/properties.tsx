import { ProjectProperties } from "../projects/tree";
import { Meta } from "./shared/record-fields";
import { useStudio } from "../workbench/controller";
import { Rows } from "../workbench/rows";
import { colors, type RecordItem as R } from "../model";
import { Button, InspectorSection, Checkbox } from "../ui";
import { Check } from "lucide-react";
import { calendars, frequencies, states } from "./dates";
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
      s.update(r, {
        [key]: v,
        ...(r.type === "reminders" && ["date", "time"].includes(key)
          ? { alarm: "", fired: "" }
          : {}),
        ...(key === "alarm" ? { fired: "" } : {}),
      });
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
      {task &&
        r.id.startsWith("github:") &&
        input("alarm", "Напомнить", "datetime-local")}
      {task && input("milestone", "Этап")}
      {project && <ProjectProperties r={r} />}
      {r.id.startsWith("github:") && (
        <p>
          GitHub · {r.meta?.repo} #{r.meta?.number} {r.meta?.state} · только
          чтение
        </p>
      )}
      {r.type === "people" && (
        <>
          <Meta
            r={r}
            fields={{
              role: "Роли через запятую",
              contact: "Контакты",
              ...(r.meta?.extra ? { extra: "Дополнительно" } : {}),
            }}
          />
          {Object.keys(r.meta || {})
            .filter((k) => k.startsWith("custom:"))
            .map((k) => (
              <div key={k} className="bar">
                <Meta r={r} fields={{ [k]: k.slice(7) }} />
                <Button
                  onClick={() => {
                    if (!confirm("Удалить поле «" + k.slice(7) + "»?")) return;
                    const meta = { ...r.meta };
                    delete meta[k];
                    s.update(r, { meta });
                  }}
                >
                  Убрать
                </Button>
              </div>
            ))}
          <Button
            onClick={() => {
              const label = prompt("Название поля")?.trim();
              if (!label) return;
              const key = "custom:" + label;
              if (r.meta && key in r.meta) return alert("Поле уже существует");
              s.update(r, { meta: { ...r.meta, [key]: "" } });
            }}
          >
            Добавить поле
          </Button>
        </>
      )}
      {["notes", "documents"].includes(r.type) && (
        <Meta r={r} fields={{ folder: "Папка" }} />
      )}
      {r.type === "notes" && (
        <>
          <p>{r.meta?.modified?.slice(0, 10)}</p>
          <h3>Оглавление</h3>
          {r.body
            .split("\n")
            .filter((x) => /^#+ /.test(x))
            .map((x, i) => (
              <p key={i}>{x}</p>
            ))}
          <h3>Обратные ссылки</h3>
          <Rows rows={s.data.filter((x) => x.link === r.id)} />
        </>
      )}
      {r.type === "documents" && (
        <p>
          {r.title} · {r.meta?.mime} · {r.meta?.size} Б ·{" "}
          {r.meta?.modified?.slice(0, 10)}
        </p>
      )}
      {r.type === "mail" && r.meta?.sender && (
        <p>Отправитель · {r.meta.sender}</p>
      )}
      {r.type === "repos" && (
        <p>
          {r.meta?.author} · {r.status}
        </p>
      )}
      <InspectorSection title="Основное">
        {r.type === "ideas" && (
          <>
            {input(
              "status",
              "Этап",
              "",
              [
                "Входящие",
                "На рассмотрении",
                "Запланировано",
                "В работе",
                "Архив",
              ].map((x) => [x, x]),
            )}
            <Meta r={r} fields={{ category: "Категория" }} />
          </>
        )}
        {!project && input("project", "Проект", "", options("projects"))}
        {task &&
          input("priority", "Приоритет", "", [
            ["Высокий"],
            ["Средний"],
            ["Низкий"],
          ])}
        {(project || task) && !r.id.startsWith("github:") && (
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
          </>
        )}
        {input("tags", "Теги")}
      </InspectorSection>
      {(task || event || project || r.type === "reminders") && (
        <InspectorSection title="Планирование">
          {(event || task || r.type === "reminders") &&
            !r.id.startsWith("github:") && (
              <>
                {input("date", task ? "Срок" : "Дата", "date")}
                {!r.allDay && input("time", "Время", "time")}
                {event && !r.allDay && input("body", "Окончание", "time")}
              </>
            )}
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
                    s.update(r, {
                      allDay: e.target.checked,
                      time: "",
                      body: "",
                    })
                  }
                />
              </span>
            </>
          )}
          {(event || task || r.type === "reminders") &&
            !r.id.startsWith("github:") && (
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
          {project && (
            <>
              {input("milestone", "Контрольная точка")}
              {input("date", "Целевой срок", "date")}
            </>
          )}
          {task && (
            <Button
              onClick={() =>
                s.add(
                  "calendar",
                  r.project,
                  r.date || new Date().toLocaleDateString("sv-SE"),
                  {
                    title: r.title,
                    link: r.id,
                    time: "09:00",
                    body: "10:00",
                    meta: { kind: "work" },
                  },
                )
              }
            >
              Запланировать интервал
            </Button>
          )}
          {r.type === "reminders" && (
            <Button
              onClick={() => {
                const when = new Date(Date.now() + 600000);
                s.update(r, {
                  alarm:
                    when.toLocaleDateString("sv-SE") +
                    "T" +
                    when.toTimeString().slice(0, 5),
                  fired: "",
                  done: false,
                });
              }}
            >
              Отложить на 10 минут
            </Button>
          )}
        </InspectorSection>
      )}
      <InspectorSection title="Связи">
        {(event || task || project || ["mail", "repos"].includes(r.type)) &&
          input(
            "person",
            event ? "Участник" : "Исполнитель",
            "",
            options("people"),
          )}
        {(task || project) && (
          <>
            {" "}
            {input(
              "parent",
              task ? "Родительская задача" : "Родительский проект",
              "",
              options(r.type),
            )}
          </>
        )}
        {task && <>{input("depends", "Зависит от", "", options("tasks"))}</>}

        {input(
          "link",
          "Связанный объект",
          "",
          s.data.filter((x) => x.id !== r.id).map((x) => [x.id, x.title]),
        )}
      </InspectorSection>
      {r.link && s.get(r.link) && (
        <Button onClick={() => s.open(r.link!)}>{s.title(r.link)}</Button>
      )}
    </>
  );
}
export function Attachments({ r }: { r: R }) {
  const s = useStudio();
  return (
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
  );
}
