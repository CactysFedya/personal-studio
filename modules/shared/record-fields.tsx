import { useState } from "react";
import { useStudio } from "../../workbench/controller";
import type { RecordItem as R } from "../../contracts/workspace";
import { IconButton, Checkbox } from "../../ui";
import { Plus, Star, Trash2, SlidersHorizontal, Check } from "lucide-react";

export type Props = { r: R };
export function Title({ r }: Props) {
  const s = useStudio();
  return (
    <>
      <div className="bar crumb">
        {s.title(r.type)}
        <i />
        <IconButton
          title="Избранное"
          onClick={() => s.update(r, { star: !r.star })}
        >
          <Star fill={r.star ? "currentColor" : "none"} />
        </IconButton>
        <IconButton
          title="Параметры записи"
          onClick={() => (s.right ? s.inspect(r.id, r.id) : s.showProps(r.id))}
        >
          <SlidersHorizontal />
        </IconButton>
        <IconButton title="Удалить" onClick={() => s.remove(r.id)}>
          <Trash2 />
        </IconButton>
      </div>
      <input
        className="objectTitle"
        aria-label="Название"
        autoFocus={!r.title}
        placeholder="Название"
        value={r.title}
        onChange={(e) => s.update(r, { title: e.target.value })}
      />
    </>
  );
}
export function Meta({ r, fields }: { r: R; fields: Record<string, string> }) {
  const s = useStudio();
  return (
    <div className="fields">
      {Object.entries(fields).map(([k, name]) => (
        <span key={k}>
          {name}
          <input
            aria-label={name}
            value={r.meta?.[k] || ""}
            onChange={(e) =>
              s.update(r, { meta: { ...r.meta, [k]: e.target.value } })
            }
          />
        </span>
      ))}
    </div>
  );
}
export function Description({ r }: Props) {
  const s = useStudio(),
    key = r.type === "calendar" ? "details" : "body";
  return (
    <textarea
      aria-label="Описание"
      placeholder="Описание"
      value={r[key] || ""}
      onChange={(e) => s.update(r, { [key]: e.target.value })}
    />
  );
}
export function Lines({
  r,
  field,
  title,
}: Props & { field: "comments" | "checklist"; title: string }) {
  const s = useStudio(),
    [text, set] = useState(""),
    list = r[field]?.split("\n") || [],
    check = field === "checklist";
  const write = (items: string[]) => s.update(r, { [field]: items.join("\n") });
  return (
    <>
      <h3>{title}</h3>
      {list.map((line, i) => {
        const checked = check && line.startsWith("[x] "),
          edit = (v: string) => write(list.map((x, j) => (i === j ? v : x)));
        return (
          <div key={i} className="bar line">
            {check && (
              <Checkbox
                aria-label="Отметить"
                checked={checked}
                onChange={() => edit(checked ? line.slice(4) : "[x] " + line)}
              />
            )}
            <input
              aria-label={title + " " + (i + 1)}
              value={checked ? line.slice(4) : line}
              onChange={(e) => edit((checked ? "[x] " : "") + e.target.value)}
            />
            <button
              title="Убрать"
              onClick={() => write(list.filter((_, j) => i !== j))}
            >
              <Trash2 />
            </button>
          </div>
        );
      })}
      <form
        className="bar line"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) {
            write([...list, text.trim()]);
            set("");
          }
        }}
      >
        <input
          placeholder={check ? "Новый пункт" : "Добавить комментарий"}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <button disabled={!text.trim()}>
          <Plus />
        </button>
      </form>
    </>
  );
}
export function History({ r }: Props) {
  return (
    <details>
      <summary>История изменений</summary>
      {r.history?.map((x, i) => <p key={i}>{x}</p>) || <p>Изменений нет</p>}
    </details>
  );
}
export function Complete({ r }: Props) {
  const s = useStudio();
  return (
    <button className="primary" onClick={() => s.update(r, { done: !r.done })}>
      <Check />
      {r.done ? "Вернуть в работу" : "Завершить"}
    </button>
  );
}
