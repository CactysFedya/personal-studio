import { useEffect } from "react";
import { useStudio } from "../workbench/controller";
import { advance } from "./dates";
export function Alarms() {
  const s = useStudio();
  useEffect(() => {
    function check() {
      for (const r of s.data) {
        const when =
          r.alarm ||
          (r.type === "reminders" && r.date && r.title
            ? r.date + "T" + (r.time || "09:00")
            : "");
        if (
          !when ||
          r.done ||
          r.fired === when ||
          Date.parse(when) > Date.now() ||
          !Number.isFinite(Date.parse(when))
        )
          continue;
        let next = when;
        if (r.repeat && r.type !== "tasks") {
          do {
            next = advance(next.slice(0, 10), r.repeat) + next.slice(10);
          } while (Date.parse(next) <= Date.now());
        }
        s.setData((data) =>
          data.map((t) =>
            t.id === r.id ? { ...t, fired: when, alarm: next } : t,
          ),
        );
        s.notify("Напоминание • " + r.title);

        if (
          s.prefs.alerts !== "off" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          try {
            new Notification(r.title).onclick = () => s.open(r.id);
          } catch (err) {
            console.warn(err);
          }
        }
      }
    }
    check();
    const timer = setInterval(check, 15000);
    return () => clearInterval(timer);
  }, [s.data, s.prefs.alerts]);
  return null;
}
