import { useStudio } from "../../workbench/controller";
import { Rows } from "../../workbench/rows";
import { Plus } from "lucide-react";
import { Title, Description, History, type Props } from "../shared/record-fields";

export function EventCard({ r }: Props) {
  const s = useStudio();
  return (
    <div className="record">
      <Title r={r} />
      <p>
        {r.date} · {r.allDay ? "Весь день" : r.time + " – " + r.body} ·{" "}
        {r.place}
      </p>
      <Description r={r} />
      <button
        onClick={() =>
          s.add("tasks", r.project, r.date, {
            title: r.title,
            link: r.id,
            time: r.time,
          })
        }
      >
        <Plus />
        Создать задачу
      </button>
      <Rows rows={s.data.filter((t) => t.link === r.id)} />
      <History r={r} />
    </div>
  );
}
