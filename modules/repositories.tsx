import { useState } from "react";
import { useStudio } from "../workbench/controller";
import { Rows } from "../workbench/rows";
import { type Props } from "./shared/record-fields";
import { item, type RecordItem } from "../model";
import { Button } from "../ui";

const text = (v: unknown) => (typeof v === "string" ? v : "");
function parse(input: unknown, provider: string, repo: string) {
  if (!input || typeof input !== "object") throw Error("Некорректная запись");
  const data = input as Record<string, unknown>;
  const number = data.iid ?? data.number;
  if (!Number.isInteger(number) || !text(data.title))
    throw Error("Ожидается ответ Issues или Pull/Merge Requests в JSON");
  const kind =
    data.pull_request || data.base
      ? "Pull Request"
      : data.source_branch
        ? "Merge Request"
        : "Issue";
  const author = (data.user || data.author) as
    Record<string, unknown> | undefined;
  const meta = {
    provider,
    repo,
    kind,
    number: String(number),
    author: text(author?.login || author?.username),
  };
  return {
    ...item(
      "repos",
      text(data.title),
      "",
      "",
      text(data.description || data.body),
    ),
    status: text(data.state),
    meta,
  };
}
export function Repositories() {
  const s = useStudio(),
    [repo, setRepo] = useState(""),
    [error, fail] = useState("");
  const selected =
      s.filters.repos === "GitLab" ? "GitLab" : ("GitHub" as string),
    provider = selected === "GitLab" ? "GitLab" : "GitHub";
  const list = s.data.filter(
    (x) =>
      x.type === "repos" &&
      !x.id.startsWith("github:") &&
      (selected === "Избранное"
        ? x.star
        : selected.startsWith("repo:")
          ? selected === "repo:" + x.meta?.provider + "/" + x.meta?.repo
          : x.meta?.provider === provider),
  );
  async function load(file: File) {
    try {
      if (file.size > 262144) throw Error("Максимум 256 КиБ");
      const json = JSON.parse(await file.text());
      const entries = (Array.isArray(json) ? json : [json]).map((x) =>
        parse(x, provider, repo.trim()),
      );
      const key = (r: RecordItem) =>
        JSON.stringify([
          r.meta?.provider,
          r.meta?.repo,
          r.meta?.kind,
          r.meta?.number,
        ]);
      const keys = new Set(s.data.filter((x) => x.type === "repos").map(key));
      const fresh = entries.filter((x) => {
        if (keys.has(key(x))) return false;
        keys.add(key(x));
        return true;
      });
      if (!fresh.length) throw Error("Нет новых записей");
      s.setData((old) => [...fresh, ...old]);
      fail("");
      s.notify("Импортировано объектов · " + fresh.length);
    } catch (e) {
      fail(String(e));
    }
  }
  return (
    <>
      <h1>Репозитории</h1>
      <p>Локальные снимки · Синхронизация отключена</p>
      {selected === provider && (
        <>
          <h3>
            {provider} · Issues и {provider === "GitHub" ? "Pull" : "Merge"}{" "}
            Requests
          </h3>
          <div className="bar">
            <input
              aria-label="Репозиторий"
              placeholder="группа/проект"
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
            />
            <input
              type="file"
              aria-label="Импорт JSON"
              accept=".json"
              disabled={!repo.trim()}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void load(f);
              }}
            />
          </div>
          <p>
            Укажите путь проекта и выберите JSON с ответом API. Сохраняются
            заголовок, текст, номер, автор и статус.
          </p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <Rows rows={list} />
    </>
  );
}
export function RepositoryItem({ r }: Props) {
  const s = useStudio();
  return (
    <div className="record">
      <p>
        {r.meta?.provider} / {r.meta?.repo} · {r.meta?.kind} #{r.meta?.number}
      </p>
      <h1>{r.title}</h1>
      <p>
        {r.meta?.author} · {r.status}
      </p>
      <pre>{r.body}</pre>
      <Button
        onClick={() =>
          s.add("tasks", r.project, undefined, {
            title: r.title,
            body: r.body,
            person: r.person,
            link: r.id,
          })
        }
      >
        Создать задачу
      </Button>
      <Rows rows={s.data.filter((x) => x.link === r.id)} />
    </div>
  );
}
