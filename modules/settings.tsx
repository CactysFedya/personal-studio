import { useEffect, useState } from "react";
import { useStudio } from "../workbench/controller";
import { modules, type RecordItem as R } from "../model";
import { Button, IconButton, Checkbox } from "../ui";
import { ArrowUp } from "lucide-react";
import { requestAPI } from "../storage";
function download(name: string, data: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function ThemeSettings({ q }: { q: string }) {
  const s = useStudio();
  const tokens =
    "bg panel rail card line fg muted accent active hover warn orange warm ok bad action paper"
      .split(" ")
      .map((x) => "--" + x);
  const sections = [
    [
      "Цветовая тема",
      <div className="bar">
        <select
          value={s.mode}
          onChange={(e) => {
            s.setMode(e.target.value);
            s.setCustom({});
          }}
        >
          <option value="light">Arctic Light</option>
          <option value="dark">Arctic Dark</option>
          <option value="system">System</option>
        </select>
        <Button onClick={() => s.open("kit")}>UI Kit</Button>
        <Button
          onClick={() => {
            const css = getComputedStyle(document.querySelector(".shell")!);
            download(
              "theme.json",
              JSON.stringify(
                Object.fromEntries(
                  tokens.map((x) => [x, css.getPropertyValue(x).trim()]),
                ),
              ),
            );
          }}
        >
          Экспорт темы
        </Button>
        Импорт темы
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            try {
              const file = e.target.files?.[0];
              if (!file) return;
              const t = JSON.parse(await file.text());
              if (
                !Object.keys(t).length ||
                Object.entries(t).some(
                  ([k, v]) =>
                    !tokens.includes(k) ||
                    typeof v !== "string" ||
                    !/^#[a-f0-9]{6}$/i.test(v),
                )
              )
                throw Error();
              s.setCustom(t);
            } catch {
              alert("Некорректная тема");
            }
          }}
        />
      </div>,
    ],
    [
      "Модули и рабочее пространство",
      <>
        {[
          ...s.order,
          ...modules.map((x) => x.id).filter((x) => !s.order.includes(x)),
        ].map((id) => (
          <div key={id} className="bar">
            <Checkbox
              checked={s.order.includes(id)}
              onChange={() =>
                s.reorder(
                  s.order.includes(id)
                    ? s.order.filter((x) => x !== id)
                    : [...s.order, id],
                )
              }
            />
            {s.title(id)}
            <IconButton
              title="В начало"
              onClick={() =>
                s.reorder([id, ...s.order.filter((x) => x !== id)])
              }
            >
              <ArrowUp />
            </IconButton>
          </div>
        ))}
      </>,
    ],
  ] as const;
  return (
    <>
      {sections
        .filter(([k]) => k.toLowerCase().includes(q.toLowerCase()))
        .map(([k, v]) => (
          <div key={k}>
            <h3>{k}</h3>
            {v}
          </div>
        ))}
    </>
  );
}
export function Preferences() {
  const s = useStudio(),
    [query, setQuery] = useState("");
  const section = s.filters.settings || "Общие";
  useEffect(() => setQuery(""), [section]);
  const match = (v: string) =>
    v.toLowerCase().includes((query || section).toLowerCase());
  return (
    <>
      <h1>Настройки</h1>
      <input
        type="search"
        placeholder="Поиск по настройкам"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {match("Общие") && (
        <>
          <h3>Персональная рабочая среда</h3>
          <p>
            Данные хранятся на этом устройстве. Текущее состояние · {s.status}
          </p>
          <Button onClick={() => s.open("kit")}>UI Kit</Button>
        </>
      )}
      {match("Рабочее пространство") && (
        <>
          <h3>Панели и вкладки</h3>
          <p>
            Сохраните именованную раскладку или верните стандартные размеры.
          </p>
          <Button onClick={s.commands["Сохранить раскладку"]}>
            Сохранить раскладку
          </Button>
          <Button
            onClick={() => {
              s.L(236);
              s.B(0);
              s.D(0);
            }}
          >
            Сбросить размеры
          </Button>
        </>
      )}
      {match("Оформление тема") && (
        <>
          <ThemeSettings q="Цветовая" />
          <Button onClick={() => s.theme(true)}>Вернуть Arctic Light</Button>
        </>
      )}
      {match("Модули") && (
        <>
          <ThemeSettings q="Модули" />
          <Button onClick={() => s.reorder(modules.map((x) => x.id))}>
            Сбросить порядок
          </Button>
        </>
      )}
      {match("Календари") && (
        <>
          <h3>
            Часовой пояс · {Intl.DateTimeFormat().resolvedOptions().timeZone}
          </h3>
          <Button onClick={() => s.hideCalendar([])}>
            Показать все календари
          </Button>
        </>
      )}
      {["Почтовые аккаунты", "Репозитории", "ИИ"].filter(match).map((x) => (
        <p key={x}>
          {x} · подключение пока недоступно. Данные не отправляются.
        </p>
      ))}
      {match("Оформление тема") && (
        <>
          <h3>Оформление</h3>
          <button onClick={() => s.theme(!s.light)}>
            Тема • {s.light ? "Светлая" : "Тёмная"}
          </button>
        </>
      )}
      {match(
        "Данные хранилище резервное копирование импорт экспорт демо безопасность",
      ) && (
        <>
          <h3>Данные и резервные копии</h3>
          <p>
            Хранилище • {s.status}. Снимки доступны при подключении к FastAPI.
            Файлы базы не зашифрованы.
          </p>
          <a
            download="studio.json"
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(s.data))
            }
          >
            Экспорт JSON
          </a>
          <button
            onClick={async () => {
              try {
                const response = await requestAPI("/api/backup");
                if (!response.ok) throw Error();
                const { items: records, demo }: { items: R[]; demo: boolean } =
                  await response.json();
                if (!Array.isArray(records)) throw Error();
                if (confirm("Заменить текущие записи последней копией?")) {
                  localStorage.setItem("items", JSON.stringify(records));
                  localStorage.pending = "1";
                  localStorage.removeItem("layout");
                  localStorage.setItem("demo", JSON.stringify(demo));
                  location.reload();
                }
              } catch {
                alert("Копия недоступна");
              }
            }}
          >
            Восстановить последнюю копию
          </button>
          <button
            onClick={async () => {
              try {
                const res = await requestAPI("/api/backup", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ demo: s.demo, items: s.data }),
                });
                if (!res.ok) throw Error();
                alert("Копия сохранена в SQLite");
              } catch {
                alert("Для резервирования запустите версию FastAPI");
              }
            }}
          >
            Сохранить копию на сервере
          </button>
          {s.demo && (
            <button
              onClick={() => {
                if (
                  confirm(
                    "Удалить только помеченные примеры? Записи v0.1 без меток сохранятся.",
                  )
                ) {
                  const ids = s.data.filter((r) => r.demo).map((r) => r.id);
                  ids.forEach((id) => s.ref.current?.getPanel(id)?.api.close());
                  s.setData((d) =>
                    d
                      .filter((r) => !r.demo)
                      .map((r) => ({
                        ...r,
                        ...Object.fromEntries(
                          ["project", "parent", "depends", "person", "link"]
                            .filter((k) =>
                              ids.includes(String(r[k as keyof R])),
                            )
                            .map((k) => [k, ""]),
                        ),
                      })),
                  );
                  s.setDemo(false);
                }
              }}
            >
              Удалить демонстрационные записи
            </button>
          )}
        </>
      )}
      {match("горячие сочетания клавиш") && (
        <>
          <h3>Сочетания клавиш</h3>
          <p>
            Ctrl K — поиск · Ctrl Shift P — команды · Ctrl B — проводник · Ctrl
            J — уведомления · Ctrl Enter — создать задачу · Ctrl 1–7 — модули
          </p>
        </>
      )}
      {match("О приложении") && <p>Personal Studio 0.3 · Arctic Soft</p>}
    </>
  );
}
