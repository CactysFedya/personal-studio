import { useStudio } from "../../workbench/controller";
import { day, type RecordItem as R } from "../../model";
import { Bell, Plus } from "lucide-react";
import { dateOf, timeOf } from "../dates";
import { Title, Complete, Description, type Props } from "../shared/record-fields";

export function ReminderCard({ r }: Props) {
  const s = useStudio();
  return (
    <div className="record">
      <Title r={r} />
      <p>{r.alarm?.replace("T", " ") || r.date + " " + r.time}</p>
      <Complete r={r} />
      <Description r={r} />
      {s.get(r.link || "") && (
        <button onClick={() => s.open(r.link!)}>Открыть источник</button>
      )}
    </div>
  );
}
export function Timeline() {
  const s = useStudio(),
    f = s.filters.reminders || "Все",
    when = (r: R) => r.alarm || r.date + "T" + (r.time || "09:00");
  const rows = s.data
    .filter(
      (r) =>
        r.type === "reminders" &&
        (f === "Все" ||
          (f === "Завершённые" && r.done) ||
          (f === "Сработавшие" && r.fired) ||
          (!r.done &&
            ((f === "Сегодня" && when(r).startsWith(day())) ||
              (f === "Предстоящие" && Date.parse(when(r)) > Date.now()) ||
              (f === "Повторяющиеся" && r.repeat)))),
    )
    .sort((a, b) => when(a).localeCompare(when(b)));
  return (
    <>
      <div className="heading">
        <h1>Напоминания</h1>
        <i />
        <button
          onClick={async () =>
            alert(
              "Notification" in window
                ? await Notification.requestPermission()
                : "Недоступно",
            )
          }
        >
          <Bell />
          Уведомления ОС
        </button>
        <button className="primary" onClick={() => s.add("reminders")}>
          <Plus />
          Добавить
        </button>
      </div>
      <p>
        Проверка при открытом приложении ·{" "}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}
      </p>
      {rows.map((r) => (
        <div className="bar tile" key={r.id}>
          <time>{when(r).replace("T", " ")}</time>
          <button onClick={() => s.open(r.id)}>{s.title(r.id)}</button>
          <i />
          {r.link && <button onClick={() => s.open(r.link!)}>Источник</button>}
          <button
            onClick={() => {
              const d = new Date(Date.now() + 600000);
              s.update(r, {
                alarm: dateOf(d) + "T" + timeOf(d),
                fired: "",
                done: false,
              });
            }}
          >
            +10 мин
          </button>
          <Complete r={r} />
        </div>
      ))}
      {!rows.length && <p>Нет напоминаний</p>}
    </>
  );
}
