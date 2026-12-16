import { useState } from "react";
import { useStudio } from "../workbench/controller";
import { requestAPI } from "../storage";
import { Button, SearchInput } from "../ui";
import { type Props, Title, Description, Meta } from "./shared/record-fields";
import { ArrowUpRight, Star } from "lucide-react";
import { item, type RecordItem as R } from "../model";

export function unread(r: R) {
  return (
    r.type === "mail" && r.status === "Все входящие" && r.meta?.read !== "1"
  );
}
export function Message({
  r,
  embedded = false,
}: Props & { embedded?: boolean }) {
  const s = useStudio();
  const draft = r.status === "Черновики";
  const from = (type: string) =>
    s.add(type, r.project, undefined, {
      title: r.title,
      link: r.id,
      person: r.person,
      body: type === "notes" ? r.body : "",
    });
  return (
    <div className="record message">
      {draft ? (
        <>
          <Title r={r} />
          <Meta r={r} fields={{ recipient: "Кому" }} />
          <Description r={r} />
          <p>Черновик хранится локально. Отправка недоступна.</p>
        </>
      ) : (
        <>
          <div className="bar">
            <h3>{r.title}</h3>
            <i />
            <button
              aria-label="Избранное"
              onClick={() => s.update(r, { star: !r.star })}
            >
              <Star fill={r.star ? "currentColor" : "none"} />
            </button>
            {embedded && (
              <button title="Открыть письмо" onClick={() => s.open(r.id)}>
                <ArrowUpRight />
              </button>
            )}
          </div>
          <p>
            {r.meta?.sender} · {r.meta?.sent}
          </p>
          <div className="bar">
            <Button onClick={() => from("tasks")}>Создать задачу</Button>
            <Button onClick={() => from("reminders")}>Напомнить</Button>
            <Button onClick={() => from("notes")}>Создать заметку</Button>
            <Button
              onClick={() =>
                s.update(r, {
                  status: r.status === "Архив" ? "Все входящие" : "Архив",
                })
              }
            >
              {r.status === "Архив" ? "Во входящие" : "В архив"}
            </Button>
            <Button
              onClick={() =>
                s.update(r, {
                  status: r.status === "Корзина" ? "Все входящие" : "Корзина",
                })
              }
            >
              {r.status === "Корзина" ? "Вернуть" : "В корзину"}
            </Button>
          </div>
          <pre>{r.body}</pre>
        </>
      )}
    </div>
  );
}
export function Inbox() {
  const s = useStudio(),
    [q, Q] = useState(""),
    [error, fail] = useState("");
  const filter = s.filters.mail || "Все входящие";
  const items = s.data.filter(
    (r) =>
      r.type === "mail" &&
      (filter === "Избранные"
        ? r.star
        : filter === "Непрочитанные"
          ? unread(r)
          : r.status === filter) &&
      [r.title, r.body, r.meta?.sender]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const current = s.get(s.selected.mail);
  async function load(file: File) {
    fail("");
    try {
      if (file.size > 262144) throw Error("Лимит EML — 256 КиБ");
      const res = await requestAPI("/api/mail/decode", {
        method: "POST",
        headers: { "Content-Type": "message/rfc822" },
        body: file,
      });
      if (!res.ok)
        throw Error(
          "Нужен файл EML с текстовой частью и работающий локальный FastAPI",
        );
      const { subject, body, ...meta } = await res.json();
      s.filter("mail", "Все входящие");
      s.setData((old) => [
        {
          ...item("mail", subject, "", "", body),
          meta,
          status: "Все входящие",
        },
        ...old,
      ]);
      s.notify("Импорт письма • " + subject);
      Q("");
    } catch (e) {
      fail(String(e));
    }
  }
  return (
    <>
      <div className="heading">
        <h1>Почта</h1>
        <SearchInput
          placeholder="Поиск писем"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <i />
        <button
          className="primary"
          onClick={() =>
            s.add("mail", "", undefined, {
              title: "Новое письмо",
              status: "Черновики",
            })
          }
        >
          Новый черновик
        </button>
      </div>
      <div className="bar">
        Импорт EML
        <input
          aria-label="Импорт EML"
          type="file"
          accept=".eml"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void load(f);
          }}
        />
      </div>
      <p>
        Локальные письма · Синхронизация и отправка отключены. Импортируется
        только текст.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="reading">
        <div>
          <h3>
            {filter} · {items.length}
          </h3>
          {items.map((r) => (
            <button
              key={r.id}
              className={current?.id === r.id ? "selected" : ""}
              onClick={() => {
                if (r.status === "Черновики") return s.open(r.id);
                s.inspect(r.id, "mail");
                if (unread(r)) s.update(r, { meta: { ...r.meta, read: "1" } });
              }}
              onDoubleClick={() => s.open(r.id)}
            >
              {unread(r) ? "● " : ""}
              {r.title}
            </button>
          ))}
          {!items.length && <p>Писем нет</p>}
        </div>
        {current?.type === "mail" && current.status !== "Черновики" ? (
          <Message r={current} embedded />
        ) : (
          <p>Выберите письмо для чтения</p>
        )}
      </div>
    </>
  );
}
