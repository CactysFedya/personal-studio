import { useState } from "react";
import { useStudio, saved } from "../../workbench/controller";
import { Tabs, SearchInput } from "../../ui";
import { MarkdownView } from "../../projects/markdown";
import { kinds, rowId, type Row, type Repo } from "../store";
import { External } from "./shared";
import { Participants } from "./participants";
import { Sync } from "./sync";
import { useCachePage } from "../cache-page";

function RowView({ x }: { x: Row }) {
  const s = useStudio(),
    key = rowId(x),
    record = s.get(key);
  const doc = s.git.rows.find(
    (d) => d.repo === x.repo && d.kind === "document" && d.id === x.id,
  );
  async function load() {
    const response = await s.git.call("sync", { repo: x.repo, path: x.title });
    if (response && !response.message.includes(" · 0 · "))
      s.open(rowId({ ...x, kind: "document" }), false, x.title);
  }
  const title = [
    x.number && "#" + x.number,
    x.title || x.body?.slice(0, 90) || x.id,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="gitRow">
      <div className="bar">
        {record ? (
          <button onClick={() => s.open(key)}>{title}</button>
        ) : x.kind === "docs" ? (
          <>
            <button onClick={() => (doc ? s.open(rowId(doc)) : load())}>
              {title}
            </button>
            {doc && <button onClick={load}>Обновить</button>}
          </>
        ) : (
          <b>{title}</b>
        )}
        <small>
          {[
            x.stale && "Вне выборки",
            x.draft && "Draft",
            x.state,
            x.protected && "Protected",
            x.conclusion || x.status,
            x.head_branch,
            x.head && x.head + " → " + x.base,
            x.sha?.slice(0, 8),
            x.kind === "branches" &&
              s.git.repos.find((r) => r.id === x.repo)?.default_branch ===
                x.title &&
              "Основная",
            x.kind === "branches" &&
              s.git.rows
                .filter(
                  (y) =>
                    y.repo === x.repo &&
                    y.kind === "pulls" &&
                    y.head === x.title &&
                    !y.stale,
                )
                .map((y) => "PR #" + y.number)
                .join(", "),
            x.updated?.slice(0, 10),
            x.due_on,
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
        <i />
        <External url={x.url} />
      </div>
      <small>
        {[
          x.author?.login || x.authorName,
          x.kind === "branches" &&
            s.git.rows.find(
              (y) =>
                y.repo === x.repo && y.kind === "commits" && y.sha === x.sha,
            )?.authorName,
          x.assignees?.map((a) => "@" + a.login).join(" "),
          x.labels?.join(", "),
          x.milestone,
          x.reviewers?.map((u) => "Review @" + u.login).join(" "),
          x.assets?.join(", "),
          x.description,
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
      {x.kind === "projects" && (
        <>
          {x.items?.nodes.map((i) => (
            <div key={i.id} className="bar">
              <External
                url={i.content?.url}
                text={i.content?.title || "Открыть"}
              />
              {i.fieldValues.nodes.map((f, j) => (
                <small key={j}>
                  {f.field?.name}{" "}
                  {f.name || f.date || f.title || f.text || f.number}
                </small>
              ))}
            </div>
          ))}
        </>
      )}
      {x.body && !record && <MarkdownView text={x.body} />}
    </div>
  );
}
function TechnicalSection({ repo: r, kind, q, state, revision }: {
  repo: Repo; kind: string; q: string; state: string; revision: string;
}) {
  const result = useCachePage(r.id, kind, q, state, revision);
  const rows = result.page?.rows ?? [];
  return (
    <section>
      <h3>{r.full_name} · {result.loading || result.error ? "—" : rows.length}</h3>
      {r.error && <p className="error">{r.error} · показан кеш</p>}
      {result.loading ? <p>Чтение локального кеша…</p> : result.error ? (
        <p className="error">{result.error}</p>
      ) : rows.length ? (
        kind === "members" ? <Participants rows={rows} /> : rows.map((x) =>
          kind === "readme"
            ? <MarkdownView key={x.id} text={x.body || ""} base={x.url} />
            : <RowView key={x.id} x={x} />
        )
      ) : (
        <p>{r.settings.categories?.includes(kind)
          ? "Нет данных в выборке" : "Раздел не выбран для синхронизации"}</p>
      )}
      {(result.number > 1 || result.page?.next != null) && (
        <div className="bar">
          <button disabled={result.loading || result.number === 1} onClick={result.previous}>Назад</button>
          <small>Страница {result.number} · {rows.length} записей</small>
          <button disabled={result.loading || result.page?.next == null} onClick={result.next}>Далее</button>
        </div>
      )}
      <Sync key={JSON.stringify(r.settings)} repo={r} />
    </section>
  );
}

export function Technical({ repos, scope }: { repos: Repo[]; scope: string }) {
  const s = useStudio(),
    [tab, T] = saved("gitTab:" + scope, "Issues"),
    [q, Q] = useState(""),
    [filter, F] = useState(""),
    [state, S] = useState("");
  const kind = Object.keys(kinds).find((k) => kinds[k] === tab);
  return (
    <div className="gitPanel">
      <div className="bar">
        <Tabs
          values={Object.values(kinds)}
          value={tab}
          onChange={(v) => {
            T(v);
            S("");
            Q("");
          }}
        />
      </div>
      <div className="bar">
        {repos.length > 1 && (
          <select value={filter} onChange={(e) => F(e.target.value)}>
            <option value="">Все репозитории</option>
            {repos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.full_name}
              </option>
            ))}
          </select>
        )}
        <SearchInput
          placeholder="Текст, автор, метка"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        {["issues", "pulls"].includes(kind || "") && (
          <select value={state} onChange={(e) => S(e.target.value)}>
            <option value="">Все статусы</option>
            <option>open</option>
            <option>closed</option>
            <option>merged</option>
          </select>
        )}
      </div>
      {repos
        .filter((r) => !filter || r.id === filter)
        .map((r) => kind && (
          <TechnicalSection
            key={JSON.stringify([r.id, kind, q, state, s.git.events[0]?.stamp])}
            repo={r} kind={kind} q={q.slice(0, 300)} state={state}
            revision={s.git.events[0]?.stamp || ""}
          />
        ))}
    </div>
  );
}
