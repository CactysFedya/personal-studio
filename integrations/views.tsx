import { useRef, useState } from "react";
import { useStudio, saved } from "../workbench/controller";
import { item, type RecordItem as R } from "../model";
import { Button, Tabs, SearchInput, DataTable } from "../ui";
import { Repositories, RepositoryItem } from "../modules/repositories";
import { MarkdownView } from "../projects/markdown";
import { Categories } from "./picker";
import {
  defaults,
  kinds,
  repoId,
  rowId,
  identity,
  type Repo,
  type Row,
  type User,
} from "./store";
import { Star, GitBranch, RefreshCw } from "lucide-react";
const stamp = (s?: string) => (s ? new Date(s).toLocaleString("ru") : "—");
function External({ url, text = "GitHub ↗" }: { url?: string; text?: string }) {
  return url?.startsWith("https://github.com/") ? (
    <a target="_blank" rel="noopener noreferrer" href={url}>
      {text}
    </a>
  ) : null;
}
export function Journal({ ids }: { ids?: string[] }) {
  const { git } = useStudio();
  return (
    <div className="gitPanel">
      <h3>Журнал синхронизации</h3>
      {git.busy > 0 && <p>В очереди и в работе · {git.busy}</p>}
      <pre className="gitlog">
        {git.events
          .filter((e) => !ids || ids.includes(e.repo))
          .map((e) =>
            [
              stamp(e.stamp),
              git.repos.find((r) => r.id === e.repo)?.full_name,
              e.message,
            ].join("  "),
          )
          .join("\n") || "Операций пока нет"}
      </pre>
    </div>
  );
}
export function GitSettings() {
  const s = useStudio(),
    { git } = s,
    token = useRef<HTMLInputElement>(null);
  return (
    <div className="gitPanel">
      <h3>GitHub · только чтение</h3>
      <p>
        Fine-grained PAT · выберите репозитории и разрешите чтение Contents,
        Issues, Pull requests и Actions по необходимости. Сеанс действует до
        остановки локального API или отключения аккаунта.
      </p>
      {git.online ? (
        <form
          className="bar"
          onSubmit={(e) => {
            e.preventDefault();
            const el = token.current!,
              value = el.value.trim();
            el.value = "";
            if (value) void git.call("connect", { token: value });
          }}
        >
          <input
            aria-label="Токен GitHub"
            ref={token}
            type="password"
            autoComplete="off"
            placeholder="Fine-grained PAT"
            required
          />
          <Button className="primary" type="submit" disabled={!!git.busy}>
            Подключить
          </Button>
        </form>
      ) : (
        <p>Запустите локальный сервер Personal Studio.</p>
      )}
      <p role="status">{git.busy ? "Запрос к GitHub…" : git.message}</p>
      {git.accounts.map((a) => (
        <div key={a.id}>
          <div className="bar">
            {a.avatar?.startsWith("https://avatars.githubusercontent.com/") && (
              <img src={a.avatar} referrerPolicy="no-referrer" width={24} />
            )}
            <b>{a.login}</b>
            {a.connected ? "Подключён" : "Вне сети"} · {stamp(a.refreshed)}
          </div>
          <div className="bar">
            <Button
              disabled={!a.connected || !!git.busy}
              onClick={() => git.call("refresh", { account: a.id })}
            >
              Проверить и обновить
            </Button>
            <Button
              disabled={!a.connected || !!git.busy}
              onClick={() => git.call("disconnect", { account: a.id })}
            >
              Отключить
            </Button>
          </div>
        </div>
      ))}
      <Button onClick={() => s.navigate("repos", "Все")}>
        Все репозитории
      </Button>{" "}
      <Button onClick={() => s.navigate("settings", "Синхронизация")}>
        Журнал
      </Button>
    </div>
  );
}
export function RepoSide() {
  const s = useStudio(),
    { git } = s;
  return (
    <>
      <h3>Репозитории</h3>
      {[
        "Все",
        "Избранное",
        "Связанные",
        "Без проекта",
        "Скрытые",
        "Архив",
        "GitHub",
        "GitLab",
        ...git.accounts.map((a) => "@" + a.login),
        ...new Set(git.repos.map((r) => r.owner.login + "/")),
      ].map((k) => (
        <button
          key={k}
          className={(s.filters.repos || "Все") === k ? "selected" : ""}
          onClick={() => s.navigate("repos", k)}
        >
          {k}
        </button>
      ))}
      {git.accounts.map((a) => (
        <details key={a.id}>
          <summary>{a.login} · GitHub</summary>
          {git.repos
            .filter(
              (r) =>
                r.accounts.includes(a.id) && s.prefs["hide:" + r.id] !== "1",
            )
            .map((r) => (
              <button key={r.id} onClick={() => s.open(repoId(r.id))}>
                <GitBranch />
                {r.full_name}
              </button>
            ))}
        </details>
      ))}
      <h3>Подключение</h3>
      {["GitHub", "Синхронизация"].map((k) => (
        <button key={k} onClick={() => s.navigate("settings", k)}>
          Настройки · {k}
        </button>
      ))}
    </>
  );
}
function Sync({ repo }: { repo: Repo }) {
  const { git } = useStudio(),
    [cfg, C] = useState(repo.settings),
    [account, A] = useState("");
  const accounts = git.accounts.filter(
    (a) => a.connected && repo.accounts.includes(a.id),
  );
  return (
    <details>
      <summary>
        Синхронизация · {repo.settings.auto ? "Авто" : "Вручную"} ·{" "}
        {stamp(repo.updated)}
      </summary>
      <div className="bar">
        <select value={account} onChange={(e) => A(e.target.value)}>
          <option value="">Доступный аккаунт</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.login}
            </option>
          ))}
        </select>
        <label>
          Ветка{" "}
          <input
            value={cfg.branch || ""}
            placeholder={repo.default_branch}
            onChange={(e) => C({ ...cfg, branch: e.target.value })}
          />
        </label>
        <label>
          Страниц{" "}
          <input
            type="number"
            min={1}
            max={100}
            value={cfg.pages ?? 5}
            onChange={(e) => C({ ...cfg, pages: +e.target.value })}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={!!cfg.auto}
            onChange={(e) => C({ ...cfg, auto: e.target.checked })}
          />
          Авто
        </label>
        <label>
          Минут{" "}
          <input
            type="number"
            min={1}
            max={1440}
            value={cfg.minutes ?? 5}
            onChange={(e) => C({ ...cfg, minutes: +e.target.value })}
          />
        </label>
      </div>
      <Categories
        values={cfg.categories || defaults}
        set={(categories) => C({ ...cfg, categories })}
      />
      <Button
        disabled={!!git.busy || !accounts.length}
        onClick={() => git.call("sync", { repo: repo.id, account, ...cfg })}
      >
        Применить и обновить
      </Button>
      <Button
        disabled={!!git.busy}
        onClick={() => git.call("pause", { repo: repo.id })}
      >
        Остановить автообновление
      </Button>
      <Button
        disabled={!!git.busy}
        onClick={() => {
          if (
            confirm(
              "Остановить автообновление и очистить загруженные данные репозитория? Личные поля и связи сохранятся до повторной загрузки.",
            )
          )
            void git.call("clear", { repo: repo.id });
        }}
      >
        Очистить кеш
      </Button>
      <p>{accounts.length ? git.message : "Подключите аккаунт с доступом"}</p>
    </details>
  );
}
export function RepoList() {
  const s = useStudio(),
    { git } = s,
    [q, Q] = useState(""),
    [sort, Sort] = saved("repoSort", "Название"),
    f = s.filters.repos || "Все";
  const list = git.repos
    .filter((r) => {
      const projects = s.data.filter(
        (p) => p.type === "projects" && p.links?.includes(repoId(r.id)),
      );
      return (
        [
          r.full_name,
          r.language,
          r.description,
          r.visibility,
          ...(r.topics || []),
          ...projects.map((p) => p.title),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()) &&
        (f === "Скрытые"
          ? s.prefs["hide:" + r.id] === "1"
          : s.prefs["hide:" + r.id] !== "1") &&
        (f === "Скрытые" ||
          ["Все", "GitHub"].includes(f) ||
          (f === "Архив" && r.archived) ||
          (f === "Избранное" && s.get(repoId(r.id))?.star) ||
          (f === "Связанные" && projects.length) ||
          (f === "Без проекта" && !projects.length) ||
          f === r.owner.login + "/" ||
          git.accounts.some(
            (a) => f === "@" + a.login && r.accounts.includes(a.id),
          ))
      );
    })
    .sort((a, b) =>
      sort === "Активность"
        ? (b.updated_at || "").localeCompare(a.updated_at || "")
        : sort === "Язык"
          ? (a.language || "").localeCompare(b.language || "")
          : a.full_name.localeCompare(b.full_name),
    );
  function count(r: Repo, k: string) {
    return r.updated && !r.error && r.settings.categories?.includes(k)
      ? git.rows.filter(
          (x) =>
            x.repo === r.id && x.kind === k && !x.stale && x.state === "open",
        ).length
      : "—";
  }
  return (
    <div className="gitPanel">
      <div className="heading">
        <h1>Репозитории</h1>
        <i />
        <Button onClick={() => s.navigate("settings", "GitHub")}>
          Аккаунты GitHub
        </Button>
      </div>
      {f !== "GitLab" && (
        <>
          <div className="bar">
            <SearchInput
              placeholder="Название, язык, проект, тема"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
            <select
              aria-label="Сортировка"
              value={sort}
              onChange={(e) => Sort(e.target.value)}
            >
              <option>Название</option>
              <option>Активность</option>
              <option>Язык</option>
            </select>
            <Button
              disabled={!!git.busy || !git.accounts.some((a) => a.connected)}
              onClick={() =>
                git.accounts
                  .filter((a) => a.connected)
                  .forEach((a) => void git.call("refresh", { account: a.id }))
              }
            >
              Обновить список
            </Button>
            <small>
              {list.length} из {git.repos.length} ·{" "}
              {git.accounts.filter((a) => a.connected).length} онлайн
            </small>
          </div>
          {list.length ? (
            <DataTable
              columns={[
                "Репозиторий",
                "Язык",
                "Ветка",
                "Issues / PR",
                "Обновлён",
                "Кеш",
                "Проекты",
                "",
              ]}
            >
              {list.map((r) => (
                <tr key={r.id}>
                  <td>
                    <button onClick={() => s.open(repoId(r.id))}>
                      <GitBranch />
                      {r.full_name}
                    </button>
                    <small>
                      GitHub · {r.visibility} {r.archived ? "· архив" : ""}
                    </small>
                  </td>
                  <td>{r.language || "—"}</td>
                  <td>{r.default_branch}</td>
                  <td>
                    {count(r, "issues")} / {count(r, "pulls")}
                  </td>
                  <td>{r.updated_at?.slice(0, 10)}</td>
                  <td>{r.error ? "Ошибка" : r.updated ? "Есть" : "—"}</td>
                  <td>
                    {s.data
                      .filter(
                        (x) =>
                          x.type === "projects" &&
                          x.links?.includes(repoId(r.id)),
                      )
                      .map((x) => (
                        <button key={x.id} onClick={() => s.open(x.id)}>
                          {x.title}
                        </button>
                      ))}
                  </td>
                  <td>
                    <button
                      onClick={() =>
                        s.pref("hide:" + r.id, f === "Скрытые" ? "0" : "1")
                      }
                    >
                      {f === "Скрытые" ? "Вернуть" : "Скрыть"}
                    </button>
                  </td>
                </tr>
              ))}
            </DataTable>
          ) : (
            <p>
              Нет доступных репозиториев для этого фильтра. Подключите аккаунт
              или измените поиск.
            </p>
          )}
        </>
      )}
      {f === "GitLab" && <p>GitLab · доступен локальный импорт JSON.</p>}
      <details open={f === "GitLab"}>
        <summary>Локальные снимки JSON</summary>
        <Repositories />
      </details>
    </div>
  );
}
export function Participants({ rows }: { rows: Row[] }) {
  const s = useStudio(),
    users = new Map<string, User & { roles: Set<string> }>();
  function add(u: User | undefined, role: string) {
    if (!u) return;
    if (!users.has(u.id)) users.set(u.id, { ...u, roles: new Set() });
    users.get(u.id)!.roles.add(role);
  }
  for (const x of rows) {
    if (x.login)
      add(
        { login: x.login, id: x.id, avatar: x.avatar || "" },
        x.roles?.join(", ") || "Участник",
      );
    add(x.author, "Автор");
    x.assignees?.forEach((u) => add(u, "Исполнитель"));
    x.reviewers?.forEach((u) => add(u, "Ревью"));
  }
  return (
    <>
      {rows.some((r) => r.partial) && <p>Нет доступа к collaborators</p>}
      {!users.size && <p>Нет данных об участниках</p>}
      {[...users.values()].map((u) => {
        const uid = identity(u),
          people = s.data.filter((x) => x.type === "people"),
          p = people.find((x) => x.identities?.includes(uid));
        function bind(id: string) {
          if (p && !confirm("Изменить связь с " + p.title + "?")) return;
          const rec = id === "new" ? item("people", u.login) : null;
          s.setData((old) =>
            (rec ? [rec, ...old] : old).map((x) =>
              x.id === (rec?.id || id)
                ? {
                    ...x,
                    demo: false,
                    identities: [...new Set([...(x.identities || []), uid])],
                  }
                : x.identities?.includes(uid)
                  ? { ...x, identities: x.identities.filter((i) => i !== uid) }
                  : x,
            ),
          );
        }
        return (
          <div className="bar" key={uid}>
            <External
              url={"https://github.com/" + u.login}
              text={"@" + u.login}
            />
            <small>{[...u.roles].join(" · ")}</small>
            <i />
            {p && <button onClick={() => s.open(p.id)}>{p.title}</button>}
            <select
              aria-label={"Связь " + u.login}
              value={p?.id || ""}
              onChange={(e) => bind(e.target.value)}
            >
              <option value="">{p ? "Отвязать" : "Связать с человеком"}</option>
              <option value="new">Создать контакт</option>
              {people.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
            </select>
          </div>
        );
      })}
    </>
  );
}
export function Remote({ r }: { r: R }) {
  const s = useStudio(),
    x = s.git.rows.find((v) => rowId(v) === r.id);
  if (!x) return null;
  const detail = s.git.rows.find(
    (d) => d.repo === x.repo && d.kind === "detail" && d.id === x.id,
  );
  const comments = s.git.rows.filter(
    (c) =>
      c.repo === x.repo &&
      c.kind === "comments" &&
      c.issue_url?.endsWith("/" + x.number),
  );
  return (
    <div className="gitPanel">
      <div className="bar">
        <button onClick={() => s.open(repoId(x.repo))}>{r.meta?.repo}</button>
        {kinds[x.kind]} {x.number && "#" + x.number} · {x.state || x.branch}{" "}
        <External url={x.url} />
        <i />
        <Button onClick={() => s.inspect(r.id)}>Свойства</Button>
      </div>
      <h1>{x.title}</h1>
      <p>
        {x.stale ? "Нет в последней выборке · " : ""}Только чтение ·{" "}
        {x.author?.login} {x.head && x.head + " → " + x.base}{" "}
        {x.labels?.join(" · ")} {x.milestone} {x.updated?.slice(0, 10)}
      </p>
      {x.created_at && (
        <small>
          Создано {stamp(x.created_at)} · {x.state_reason}
        </small>
      )}
      {x.kind === "pulls" && (
        <>
          <Button
            disabled={!!s.git.busy}
            onClick={() => s.git.call("sync", { repo: x.repo, pull: x.number })}
          >
            Загрузить ревью, проверки и файлы
          </Button>
          {detail && (
            <details open>
              <summary>
                Ревизия {detail.sha?.slice(0, 8)} ·{" "}
                {detail.sha !== x.sha
                  ? "Устарела"
                  : detail.mergeable == null
                    ? "Слияние не проверено"
                    : detail.mergeable
                      ? "Без конфликтов"
                      : "Есть конфликты"}
              </summary>
              {detail.checks?.map((c, i) => (
                <p key={i}>
                  {c.name} · {c.status}
                </p>
              )) ?? <p>Проверки недоступны</p>}
              {detail.reviews?.map((v, i) => (
                <div key={i}>
                  <b>
                    {v.author?.login} · {v.state}
                  </b>
                  <MarkdownView text={v.body} />
                </div>
              ))}
              {detail.files?.map((f) => (
                <p key={f.name}>
                  {f.name} +{f.added} −{f.removed}
                </p>
              ))}
            </details>
          )}
        </>
      )}
      <MarkdownView text={r.body} base={x.url} />
      {comments.map((c) => (
        <div key={c.id}>
          <h3>
            {c.author?.login} · {stamp(c.updated)}
          </h3>
          <MarkdownView text={c.body || ""} />
        </div>
      ))}
      <Participants rows={[x]} />
      <h3>Личные заметки</h3>
      <textarea
        aria-label="Личные заметки"
        value={r.details || ""}
        onChange={(e) => s.update(r, { details: e.target.value })}
      />
    </div>
  );
}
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
        .map((r) => {
          const rows = s.git.rows.filter(
            (x) =>
              x.repo === r.id &&
              x.kind === kind &&
              (!state || x.state === state) &&
              JSON.stringify(x).toLowerCase().includes(q.toLowerCase()),
          );
          return (
            <section key={r.id}>
              <h3>
                {r.full_name} · {rows.length}
              </h3>
              {r.error && <p className="error">{r.error} · показан кеш</p>}
              {kind === "members" ? (
                <Participants rows={rows} />
              ) : rows.length ? (
                rows.map((x) =>
                  kind === "readme" ? (
                    <MarkdownView key={x.id} text={x.body || ""} base={x.url} />
                  ) : (
                    <RowView key={x.id} x={x} />
                  ),
                )
              ) : (
                <p>
                  {r.settings.categories?.includes(kind || "")
                    ? "Нет данных в выборке"
                    : "Раздел не выбран для синхронизации"}
                </p>
              )}
              <Sync key={JSON.stringify(r.settings)} repo={r} />
            </section>
          );
        })}
    </div>
  );
}
export function RepoCard({ r }: { r: R }) {
  const s = useStudio(),
    repo = s.git.repos.find((x) => repoId(x.id) === r.id);
  if (!repo)
    return r.id.startsWith("github:") ? (
      <Remote r={r} />
    ) : (
      <RepositoryItem r={r} />
    );
  return (
    <div className="gitPanel">
      <div className="heading">
        <GitBranch />
        <h1>{r.title}</h1>
        <i />
        <button onClick={() => s.update(r, { star: !r.star })}>
          <Star fill={r.star ? "currentColor" : "none"} />
        </button>
        <Button disabled={!!s.git.busy} onClick={() => s.git.sync(r.id)}>
          <RefreshCw />
          Обновить
        </Button>
      </div>
      <p>{repo.description}</p>
      <p>
        {[
          repo.visibility,
          repo.language,
          repo.default_branch,
          repo.topics?.join(", "),
          Object.keys(repo.permissions || {})
            .filter((k) => repo.permissions?.[k])
            .join(", "),
        ]
          .filter(Boolean)
          .join(" · ")}{" "}
        <External url={repo.html_url} />
      </p>
      <div className="bar">
        <Button
          onClick={() =>
            s.add("projects", "", undefined, {
              title: repo.name,
              links: [r.id],
              meta: {
                icon: "Код",
                auto: repo.settings.auto ? "1" : "0",
                importKinds: (repo.settings.categories || defaults).join(","),
              },
            })
          }
        >
          Создать проект
        </Button>
        {s.data
          .filter((x) => x.type === "projects" && x.links?.includes(r.id))
          .map((x) => (
            <button key={x.id} onClick={() => s.open(x.id)}>
              {x.title}
            </button>
          ))}
      </div>
      <Technical repos={[repo]} scope={r.id} />
      <Journal ids={[repo.id]} />
    </div>
  );
}
