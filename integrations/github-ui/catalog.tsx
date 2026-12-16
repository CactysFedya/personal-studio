import { useState } from "react";
import { useStudio, saved } from "../../workbench/controller";
import { Button, SearchInput, DataTable } from "../../ui";
import { GitBranch } from "lucide-react";
import { Repositories } from "../../modules/repositories";
import { repoId, type Repo } from "../store";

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
