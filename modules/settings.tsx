import { GitSettings } from "../integrations/github-ui/settings";
import { Journal } from "../integrations/github-ui/journal";
import { sections as blocks } from "./dashboard";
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
    "bg-app bg-panel bg-surface bg-hover bg-selected border text text-secondary accent success warning danger accent-hover accent-foreground orange"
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
          <option value="light">Nodrix Light</option>
          <option value="dark">Nodrix Dark</option>
          <option value="graphite">Graphite</option>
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
                    (!tokens.includes(k) &&
                      !"--bg --panel --rail --card --line --fg --muted --active --hover --warn --warm --ok --bad --action --paper"
                        .split(" ")
                        .includes(k)) ||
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
            <button onClick={() => s.navigate("settings", s.title(id))}>
              {s.title(id)}
            </button>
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
    query.trim()
      ? v.toLowerCase().includes(query.trim().toLowerCase())
      : v.toLowerCase().startsWith(section.toLowerCase());
  return (
    <>
      <h1>Настройки</h1>
      <input
        type="search"
        placeholder="Поиск по настройкам"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {match("Оформление") && (
        <>
          <h3>Оформление</h3>
          <button onClick={() => s.navigate("settings", "Цветовые темы")}>
            Цветовые темы · {s.mode}
          </button>
          <button onClick={() => s.navigate("settings", "Типографика")}>
            Типографика
          </button>
        </>
      )}
      {match("Типографика шрифт") && (
        <label>
          Roboto Variable
          <select
            value={s.prefs.font || "13"}
            onChange={(e) => s.pref("font", e.target.value)}
          >
            {[12, 13, 14, 15].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      )}
      {match("Панели") && (
        <>
          <h3>Панели</h3>
          <button
            onClick={() => {
              s.L(250);
              s.B(286);
              s.D(0);
            }}
          >
            Стандартная ширина панелей
          </button>
        </>
      )}
      {match("Вкладки") && (
        <>
          <h3>Вкладки</h3>
          {[
            ["restore", "Восстанавливать рабочее пространство"],
            ["preview", "Предпросмотр заметок и документов"],
          ].map(([key, title]) => (
            <label key={key}>
              <Checkbox
                checked={s.prefs[key] !== "off"}
                onChange={(e) => s.pref(key, e.target.checked ? "on" : "off")}
              />
              {title}
            </label>
          ))}
        </>
      )}
      {match("GitHub") && <GitSettings />}
      {match("Синхронизация") && <Journal />}
      {match("Интеграции") && (
        <Button onClick={() => s.navigate("settings", "GitHub")}>GitHub</Button>
      )}
      {match("Интеграции") && (
        <p>
          Доступны локальные EML и JSON, а также запросы к Ollama по
          подтверждению.
        </p>
      )}
      {match("ИИ Ollama") && (
        <>
          <h3>Локальный ассистент</h3>
          <p>
            Ollama · 127.0.0.1:11434 · Укажите установленную локальную модель из
            ollama list. Оставьте поле пустым, чтобы отключить запросы.
          </p>
          <input
            placeholder="Имя модели Ollama"
            value={s.prefs.model || ""}
            onChange={(e) => s.pref("model", e.target.value)}
          />
        </>
      )}
      {match("Уведомления") && (
        <label>
          <Checkbox
            checked={s.prefs.alerts !== "off"}
            onChange={(e) => {
              s.pref("alerts", e.target.checked ? "on" : "off");
              if (e.target.checked && "Notification" in window)
                void Notification.requestPermission();
            }}
          />
          Системные уведомления при открытом приложении
        </label>
      )}
      {match("Мой день") && (
        <>
          <h3>Модули / Мой день</h3>
          {[
            ...s.widgets,
            ...Object.keys(blocks).filter((k) => !s.widgets.includes(k)),
          ].map((k) => (
            <div className="bar" key={k}>
              <Checkbox
                aria-label={blocks[k]}
                checked={s.widgets.includes(k)}
                onChange={(e) =>
                  s.setWidgets(
                    e.target.checked
                      ? [...s.widgets, k]
                      : s.widgets.filter((id) => id !== k),
                  )
                }
              />
              {blocks[k]}
              <IconButton
                title="В начало"
                onClick={() =>
                  s.setWidgets([k, ...s.widgets.filter((id) => id !== k)])
                }
              >
                <ArrowUp />
              </IconButton>
            </div>
          ))}
        </>
      )}
      {modules
        .filter((x) => x.id !== "home" && match(x.title))
        .map((x) => (
          <div key={x.id}>
            <h3>Модули / {x.title}</h3>
            <label>
              <Checkbox
                checked={s.prefs["side:" + x.id] !== "off"}
                onChange={(e) =>
                  s.pref("side:" + x.id, e.target.checked ? "on" : "off")
                }
              />
              Показывать боковую панель раздела
            </label>
          </div>
        ))}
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
              s.L(250);
              s.B(0);
              s.D(0);
            }}
          >
            Сбросить размеры
          </Button>
        </>
      )}
      {match("Цветовые темы тема") && (
        <>
          <ThemeSettings q="Цветовая" />
          <Button onClick={() => s.theme(true)}>Вернуть Nodrix Light</Button>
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
      {["Почтовые аккаунты", "GitLab"].filter(match).map((x) => (
        <p key={x}>
          {x} · подключение пока недоступно. Данные не отправляются.
        </p>
      ))}
      {match("Безопасность") && (
        <>
          <h3>Локальные данные</h3>
          <p>
            База, экспорт и снимки не зашифрованы. Сервер предназначен для
            127.0.0.1. Пароли в записях хранить нельзя.
          </p>
          <Button onClick={() => s.pref("model", "")}>
            Отключить запросы к Ollama
          </Button>
        </>
      )}
      {match("Хранилище") && (
        <>
          <h3>Хранилище</h3>
          <p>
            {s.status} · Объектов {s.local.length} · Объём записей{" "}
            {Math.ceil(new Blob([JSON.stringify(s.local)]).size / 1024)} КиБ
          </p>
          <Button
            onClick={() => s.navigate("settings", "Резервное копирование")}
          >
            Перейти к копиям и экспорту
          </Button>
        </>
      )}
      {match("Резервное копирование импорт экспорт демо данные") && (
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
              encodeURIComponent(JSON.stringify(s.local))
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
                  body: JSON.stringify({ demo: s.demo, items: s.local }),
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
                  const ids = s.local.filter((r) => r.demo).map((r) => r.id);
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
      {match("Горячие клавиши сочетания клавиш") && (
        <>
          <h3>Сочетания клавиш</h3>
          <p>
            Ctrl K — поиск · Ctrl Shift P — команды · Ctrl B — проводник · Ctrl
            J — уведомления · Ctrl Enter — создать задачу · Ctrl 1–7 — модули
          </p>
        </>
      )}
      {match("О приложении") && (
        <p>Personal Studio 0.5.1 · Nodrix Engineering UI</p>
      )}
    </>
  );
}
