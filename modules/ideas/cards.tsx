import { useStudio, saved } from "../../workbench/controller";
import { Rows } from "../../workbench/rows";
import { Tabs } from "../../ui";
import { Plus } from "lucide-react";
import { moduleFor } from "../../workbench/registry";
import { Attachments } from "../properties";
import { Title, Description, type Props } from "../shared/record-fields";

export function Ideas() {
  const s = useStudio(),
    [view, V] = saved("ideaView", "Список"),
    f = s.filters.ideas || "Все",
    rows = s.data.filter(
      (x) =>
        x.type === "ideas" &&
        (f === "Все" ||
          f === "category:" + x.meta?.category ||
          (x.status || "Входящие") === f ||
          (f.startsWith("#") && x.tags?.includes(f.slice(1)))),
    );
  return (
    <>
      <div className="heading">
        <h1>Идеи</h1>
        <Tabs values={["Список", "Kanban"]} value={view} onChange={V} />
        <i />
        <button
          className="primary"
          onClick={() =>
            s.add("ideas", "", undefined, {
              meta: f.startsWith("category:") ? { category: f.slice(9) } : {},
              status:
                f === "Все" || f.startsWith("category:") || f.startsWith("#")
                  ? "Входящие"
                  : f,
            })
          }
        >
          <Plus />
          Идея
        </button>
      </div>
      {view === "Список" ? (
        <Rows rows={rows} />
      ) : (
        <div className="board">
          {moduleFor("ideas")!
            .filters!.slice(1)
            .map((x) => (
              <section key={x}>
                <h3>{x}</h3>
                <Rows
                  rows={rows.filter((r) => (r.status || "Входящие") === x)}
                />
              </section>
            ))}
        </div>
      )}
    </>
  );
}
export function IdeaCard({ r }: Props) {
  const s = useStudio();
  return (
    <div className="record">
      <Title r={r} />
      <Description r={r} />
      <Attachments r={r} />
      <div className="bar">
        {["tasks", "projects"].map((type) => (
          <button
            key={type}
            onClick={() =>
              s.add(type, type === "tasks" ? r.project : "", undefined, {
                title: r.title,
                body: r.body,
                link: r.id,
              })
            }
          >
            Создать {s.page(type)?.singular}
          </button>
        ))}
      </div>
      <Rows rows={s.data.filter((x) => x.link === r.id || r.link === x.id)} />
    </div>
  );
}
