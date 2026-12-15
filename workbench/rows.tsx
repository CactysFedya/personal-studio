import { useStudio } from "./controller";
import { type RecordItem as R, colors, day } from "../model";
import { Flag, FileText, Check } from "lucide-react";
import type React from "react";
const fmt = (
  date: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" },
) => new Date(date + "T12:00").toLocaleDateString("ru", options);
export function Icon({ id }: { id: string }) {
  const s = useStudio(),
    r = s.get(id),
    I = s.page(r?.type || id)?.icon || FileText;
  return <I style={{ color: r?.type === "projects" ? r.color : undefined }} />;
}
export function popup(
  e: React.MouseEvent,
  id: string,
  s: ReturnType<typeof useStudio>,
) {
  e.preventDefault();
  s.C([
    Math.min(innerWidth - 220, e.clientX),
    Math.max(0, Math.min(innerHeight - 350, e.clientY)),
    id,
  ]);
}
export function Rows({ rows }: { rows: R[] }) {
  const s = useStudio();
  return (
    <>
      {rows.map((r) => {
        const p = s.get(r.project);
        return (
          <div
            className={"row " + (r.done ? "done" : "")}
            key={r.id}
            onContextMenu={(e) => popup(e, r.id, s)}
            tabIndex={0}
            role="button"
            aria-selected={s.target?.id === r.id}
            onKeyDown={(e) => {
              if (e.key === "Enter") s.open(r.id);
            }}
            onDoubleClick={() => s.open(r.id)}
            onClick={() =>
              r.type === "tasks" && s.active === "tasks"
                ? s.inspect(r.id, "tasks")
                : s.open(r.id)
            }
          >
            {r.type === "tasks" ? (
              <button
                disabled={r.id.startsWith("github:")}
                title={r.id.startsWith("github:") ? "Статус GitHub" : "Готово"}
                className="circle"
                onClick={(e) => {
                  e.stopPropagation();
                  s.update(r, { done: !r.done });
                }}
              >
                {r.done ? <Check /> : null}
              </button>
            ) : (
              <Icon id={r.id} />
            )}
            <span>
              {r.meta?.number && "GitHub #" + r.meta.number + " · "}
              {s.title(r.id)}
            </span>
            {p && (
              <small
                style={{
                  borderLeft: "2px solid " + p.color,
                  color: "var(--muted)",
                  background: "var(--panel)",
                }}
              >
                {p.title}
              </small>
            )}
            {r.priority && (
              <Flag
                className={
                  "flag " + (r.priority === "Высокий" ? "high" : "medium")
                }
                stroke={r.priority === "Высокий" ? colors[4] : colors[3]}
              />
            )}
            {r.date && <time>{r.date !== day() ? fmt(r.date) : r.time}</time>}
          </div>
        );
      })}
      {!rows.length && <p>Нет записей</p>}
    </>
  );
}
