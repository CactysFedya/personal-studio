import { useStudio } from "../../workbench/controller";
import { useRef } from "react";
import { Button } from "../../ui";
import { stamp } from "./shared";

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
