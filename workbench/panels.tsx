import { useState, useEffect } from "react";
import {
  CalendarDays,
  ChevronDown,
  Plus,
  ChevronRight,
  Clock,
  Star,
  Folder,
  Settings,
  FileText,
  AlarmClock,
  Inbox,
  CheckCircle2,
  X,
  Search,
  Tag,
  ArrowUpRight,
  Trash2,
  Bot,
} from "lucide-react";
import { type RecordItem as R } from "../model";
import { Tabs, TreeView, SearchInput } from "../ui";
import { useStudio, saved } from "./controller";
import { moduleFor } from "./registry";
import { Rows } from "./rows";
export function Side() {
  const s = useStudio(),
    def = moduleFor(s.owner),
    Nav = def?.side;
  return (
    <>
      <label>
        {s.title(s.owner)}
        <i />
        <button title="Команды" onClick={() => s.palette("commands")}>
          <Search />
        </button>
      </label>
      {Nav && <Nav />}
    </>
  );
}
function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const s = useStudio(),
    key = "fold:" + s.owner + title,
    closed = s.filters[key] === "1";
  return (
    <section>
      <button
        className="treeHead"
        onClick={() => s.filter(key, closed ? "" : "1")}
      >
        {closed ? <ChevronRight /> : <ChevronDown />}
        {title}
      </button>
      {!closed && children}
    </section>
  );
}
const icons = [Folder, Inbox, CalendarDays, Clock, AlarmClock, CheckCircle2];
export function Navigation() {
  const s = useStudio(),
    type = s.owner,
    m = moduleFor(type),
    records = s.data.filter((r) => r.type === type),
    value = s.filters[type] || m?.filters?.[0];
  function go(v: string) {
    s.filter(type + "Search", "");
    s.navigate(type, v);
  }
  function option(v: string, label = v, idx = 0) {
    const I = v.startsWith("#") ? Tag : icons[idx % icons.length];
    return (
      <button
        key={v}
        className={"branch " + (value === v ? "selected" : "")}
        onClick={() => go(v)}
      >
        <I />
        <span>{label}</span>
      </button>
    );
  }
  function leaf(r: R, depth = 0) {
    return (
      <button
        key={r.id}
        style={{ paddingLeft: 16 + 12 * depth }}
        className={"branch " + (r.id === s.active ? "selected" : "")}
        onClick={() =>
          m?.opening === "preview" ? s.browse(r.id) : s.open(r.id)
        }
        onDoubleClick={() => s.open(r.id)}
        onContextMenu={(e) => {
          e.preventDefault();
          s.C([e.clientX, Math.min(innerHeight - 345, e.clientY), r.id]);
        }}
      >
        {r.type === "projects" ? <Folder color={r.color} /> : <FileText />}
        <span>{s.title(r.id)}</span>
        {r.star && <Star />}
      </button>
    );
  }
  const tags = [
    ...new Set(
      records.flatMap((r) => r.tags?.split(/[, ]+/) || []).filter(Boolean),
    ),
  ];
  const folders = [
    ...new Set(records.map((r) => r.meta?.folder || "Без папки")),
  ];
  if (type === "home")
    return (
      <>
        <div className="todayLabel">
          <CalendarDays />
          {new Date().toLocaleDateString("ru", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </div>
        <Section title="Быстрый сбор">
          {["tasks", "calendar", "notes", "ideas", "reminders"].map((id) => (
            <button key={id} className="branch" onClick={() => s.add(id)}>
              <Plus />{" "}
              {s.page(id)?.singular?.replace(/^./, (x) => x.toUpperCase())}
            </button>
          ))}
        </Section>
        <Section title="Избранное">
          {s.data.some((r) => r.star) ? (
            s.data.filter((r) => r.star).map((r) => leaf(r))
          ) : (
            <p>Отметьте запись звёздочкой</p>
          )}
        </Section>
      </>
    );
  return (
    <>
      {m?.filters?.map((x, i) => option(x, x, i))}
      {type === "tasks" && (
        <>
          <Section title="Проекты">
            {s.data
              .filter((r) => r.type === "projects")
              .map((r) => option("p:" + r.id, r.title))}
          </Section>
          <Section title="Сохранённые">
            <button
              className="branch"
              onClick={() => {
                const name = prompt("Имя фильтра")?.trim();
                if (name)
                  s.save({
                    ...s.presets,
                    [name]: {
                      filter: value || "Все",
                      project: value?.startsWith("p:") ? value.slice(2) : "",
                      q: s.filters.tasksSearch || "",
                      sort: s.filters.tasksSort || "Срок",
                    },
                  });
              }}
            >
              <Plus />
              Сохранить фильтр
            </button>
            {Object.entries(s.presets).map(([name, v]) => (
              <button
                className="branch"
                key={name}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (confirm("Удалить фильтр?"))
                    s.save(
                      Object.fromEntries(
                        Object.entries(s.presets).filter(([k]) => k !== name),
                      ),
                    );
                }}
                onClick={() => {
                  s.navigate("tasks", v.project ? "p:" + v.project : v.filter);
                  s.filter("tasksSearch", v.q);
                  s.filter("tasksSort", v.sort);
                }}
              >
                {name}
              </button>
            ))}
          </Section>
        </>
      )}
      {type === "projects" && (
        <Section title="Дерево проектов">
          <TreeView items={records} render={leaf} />
        </Section>
      )}
      {type === "people" &&
        ["role", "group"].map((key) => (
          <Section
            key={key}
            title={key === "group" ? "Группы и организации" : "Свои категории"}
          >
            {[
              ...new Set(
                records.flatMap((r) => r.meta?.[key]?.split(/,\s*/) || []),
              ),
            ]
              .filter((x) => x && !m?.filters?.includes(x))
              .map((x) => option(x))}
          </Section>
        ))}
      {["notes", "documents"].includes(type) &&
        folders.map((x) => (
          <Section title={x} key={x}>
            {records
              .filter((r) => (r.meta?.folder || "Без папки") === x)
              .map((r) => leaf(r))}
          </Section>
        ))}
      {["ideas", "notes", "documents", "tasks", "projects"].includes(type) && (
        <Section title="Теги">
          {tags.length ? tags.map((x) => option("#" + x)) : <p>Нет тегов</p>}
        </Section>
      )}
    </>
  );
}
export function Details({ record }: { record?: R }) {
  const s = useStudio(),
    r = record || s.target,
    Props = r && moduleFor(r.type)?.inspector;
  return (
    <>
      <label>
        Свойства
        <i />
        {!record && (
          <button aria-label="Закрыть свойства" onClick={() => s.B(0)}>
            <X />
          </button>
        )}
      </label>
      {r && Props ? (
        <>
          <h3>{s.title(r.id)}</h3>
          {r.id !== s.active && (
            <button onClick={() => s.open(r.id)}>
              <ArrowUpRight />
              Открыть карточку
            </button>
          )}
          <Props r={r} />
        </>
      ) : (
        <p>Выберите запись</p>
      )}
    </>
  );
}
export function Bottom() {
  const s = useStudio(),
    [tab, T] = useState("Уведомления"),
    [q, Q] = useState("");
  useEffect(() => {
    if (tab === "Уведомления") s.count(0);
  }, [tab, s.unread]);
  const list =
    tab === "Синхронизация"
      ? ["Синхронизация отключена"]
      : tab === "Диагностика"
        ? [s.status, Intl.DateTimeFormat().resolvedOptions().timeZone]
        : tab === "Операции"
          ? [s.status.includes("…") ? s.status : "Активных операций нет"]
          : s.logs.filter(
              (x) => tab === "Активность" || x.includes("Напоминание"),
            );
  return (
    <>
      <div
        className="drag"
        onPointerDown={(e) => {
          e.preventDefault();
          document.onpointermove = (p) =>
            s.D(
              Math.min(
                innerHeight * 0.55,
                Math.max(120, innerHeight - p.clientY - 24),
              ),
            );
          document.onpointerup = () => (document.onpointermove = null);
        }}
      />
      <div className="bar">
        <Tabs
          values={[
            "Уведомления",
            "Активность",
            "Синхронизация",
            "Операции",
            "Диагностика",
          ]}
          value={tab}
          onChange={T}
        />
        <SearchInput
          placeholder="Фильтр журнала"
          onChange={(e) => Q(e.target.value)}
        />
        <i />
        <button
          title="Очистить историю"
          onClick={() => {
            if (confirm("Очистить журнал?")) s.log([]);
          }}
        >
          <Trash2 />
        </button>
        <button onClick={() => s.D(0)}>
          <X />
        </button>
      </div>
      {!list.length && <p>Нет событий</p>}
      {list
        .filter((x) => x.toLowerCase().includes(q.toLowerCase()))
        .map((x, i) => {
          const r = s.data.find((t) => x.endsWith("• " + t.title));
          return r ? (
            <button key={i} onClick={() => s.open(r.id)}>
              {x}
            </button>
          ) : (
            <p key={i}>{x}</p>
          );
        })}
    </>
  );
}
export function Assistant() {
  const s = useStudio(),
    [source, S] = saved("source", "");
  return (
    <div className="assistant">
      <h3>
        <Bot />
        Ассистент
        <i />
        {s.assistant && (
          <button onClick={() => s.open("assistant")}>
            <ArrowUpRight />
          </button>
        )}
      </h3>
      <p>Модель не подключена. Данные не передаются. Изменения запрещены.</p>
      Источник
      <select value={source} onChange={(e) => S(e.target.value)}>
        <option value="">Без контекста</option>
        {s.data.map((x) => (
          <option key={x.id} value={x.id}>
            {x.title}
          </option>
        ))}
      </select>
      {source && <p>{s.get(source)?.body}</p>}
    </div>
  );
}
export function Offline({ type }: { type: string }) {
  const s = useStudio(),
    mail = type === "mail";
  return (
    <>
      <h1>{s.title(type)}</h1>
      <h3>{s.filters[type] || moduleFor(type)?.filters?.[0]}</h3>
      <p>
        {mail
          ? "Нет подключённых аккаунтов. Получение и отправка писем пока недоступны."
          : "Нет подключённых репозиториев. Синхронизация GitHub и GitLab ещё не реализована."}
      </p>
      <button
        onClick={() => s.navigate("settings", moduleFor(type)!.settings!)}
      >
        <Settings />
        Параметры интеграции
      </button>
    </>
  );
}
export function Explorer({ favorites }: { favorites: boolean }) {
  const s = useStudio();
  return (
    <>
      <h1>{favorites ? "Избранное" : "Все записи"}</h1>
      <Rows rows={s.data.filter((x) => !favorites || x.star)} />
    </>
  );
}
