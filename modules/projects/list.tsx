import { useStudio } from "../../workbench/controller";
import { linked as isLinked } from "../../projects/links";
import type { RecordItem as R } from "../../contracts/workspace";
import { ProgressBar } from "../../ui";

export function ProjectList({ rows }: { rows: R[] }) {
  const s = useStudio();
  return (
    <div className="projects">
      {rows.map((r) => {
        const linked = s.data.filter((t) => isLinked(r, t)),
          tasks = linked.filter((t) => t.type === "tasks"),
          open = tasks.filter((t) => !t.done).length;
        return (
          <button className="tile" key={r.id} onClick={() => s.open(r.id)}>
            <h3>
              <span style={{ color: r.color }}>●</span>
              {s.title(r.id)}
            </h3>
            <p>
              {r.done ? "Готово" : r.status || "В очереди"} ·{" "}
              {r.date || "Без срока"}
            </p>
            <ProgressBar value={tasks.length ? 1 - open / tasks.length : 0} />
            <small>
              Открыто {open} из {tasks.length} ·{" "}
              {linked
                .filter((t) => t.type === "people")
                .map((x) => x.title)
                .join(", ") ||
                s.get(r.person || "")?.title ||
                "Нет участников"}
            </small>
          </button>
        );
      })}
      {!rows.length && <p>Нет проектов</p>}
    </div>
  );
}
