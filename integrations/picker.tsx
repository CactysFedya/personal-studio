import { useState } from "react";
import { useStudio } from "../workbench/controller";
import type { RecordItem as R } from "../model";
import { defaults, kinds, repoId, type Repo } from "./store";
export function Categories({
  values,
  set,
}: {
  values: string[];
  set: (v: string[]) => void;
}) {
  return (
    <div className="bar">
      {Object.entries(kinds).map(([k, label]) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={values.includes(k)}
            onChange={(e) =>
              set(
                e.target.checked
                  ? [...values, k]
                  : values.filter((v) => v !== k),
              )
            }
          />
          {label}
        </label>
      ))}
    </div>
  );
}
export function RepoPicker({
  r,
  change,
}: {
  r: R;
  change: (p: Partial<R>) => void;
}) {
  const { git } = useStudio(),
    [q, Q] = useState(""),
    [account, A] = useState("");
  const selected = git.repos.find((x) => r.links?.includes(repoId(x.id)));
  function choose(x?: Repo) {
    change({
      links: x ? [repoId(x.id)] : [],
      title: x?.name || r.title,
      meta: {
        ...r.meta,
        importKinds: (x?.settings?.categories || defaults).join(","),
        auto: x?.settings?.auto ? "1" : "0",
      },
    });
  }
  const meta = (m: Record<string, string>) =>
    change({ meta: { ...r.meta, ...m } });
  return (
    <details className="picker gitPanel" open={!!selected || undefined}>
      <summary>Из репозитория GitHub</summary>
      <select
        aria-label="Аккаунт"
        value={account}
        onChange={(e) => A(e.target.value)}
      >
        <option value="">Все аккаунты</option>
        {git.accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.login}
          </option>
        ))}
      </select>
      <input
        placeholder="Поиск или https://github.com/owner/repo"
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
      {q.includes("/") && (
        <button
          type="button"
          disabled={!!git.busy}
          onClick={async () => {
            const result = await git.call("register", {
              url: q,
              account: account || git.accounts.find((a) => a.connected)?.id,
            });
            if (result?.repo) choose(result.repo);
          }}
        >
          Проверить URL
        </button>
      )}
      <select
        aria-label="Исходный репозиторий"
        value={selected?.id || ""}
        onChange={(e) => choose(git.repos.find((x) => x.id === e.target.value))}
      >
        <option value="">Без репозитория</option>
        {git.repos
          .filter(
            (x) =>
              x === selected ||
              ((!account || x.accounts.includes(account)) &&
                x.full_name.toLowerCase().includes(q.toLowerCase())),
          )
          .map((x) => (
            <option key={x.id} value={x.id}>
              {x.full_name}
            </option>
          ))}
      </select>
      {!git.accounts.length && <p>Подключите аккаунт в настройках GitHub.</p>}
      <small>{git.message}</small>
      {selected && (
        <>
          <p>
            {selected.description} · {selected.visibility} ·{" "}
            {selected.default_branch}
          </p>
          <Categories
            values={(r.meta?.importKinds ?? defaults.join(","))
              .split(",")
              .filter(Boolean)}
            set={(v) => meta({ importKinds: v.join(",") })}
          />
          <label>
            <input
              type="checkbox"
              checked={r.meta?.auto === "1"}
              onChange={(e) => meta({ auto: e.target.checked ? "1" : "0" })}
            />
            Автосинхронизация
          </label>
          <p>Настройки общие для всех проектов этого репозитория.</p>
        </>
      )}
    </details>
  );
}
