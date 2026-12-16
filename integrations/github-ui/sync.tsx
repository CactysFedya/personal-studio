import { useStudio } from "../../workbench/controller";
import { useState } from "react";
import { Button } from "../../ui";
import { Categories } from "../picker";
import { defaults, type Repo } from "../store";
import { stamp } from "./shared";

export function Sync({ repo }: { repo: Repo }) {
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
