import { type RecordItem as R } from "../model";
export const calendars = [
  "Личный",
  "Рабочий",
  "Университет",
  "Исследования",
  "Сроки задач",
  "Интервалы работы",
  "Напоминания",
];
export const frequencies = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"];
export const states = ["В очереди", "В работе", "Готово"];
export const dateOf = (d: Date) => d.toLocaleDateString("sv-SE");
export const timeOf = (d: Date) => d.toTimeString().slice(0, 5);
export function advance(date: string, repeat: string) {
  const d = new Date(date + "T12:00");
  if (repeat === "MONTHLY" || repeat === "YEARLY") {
    const n = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + (repeat === "MONTHLY" ? 1 : 12));
    d.setDate(
      Math.min(n, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()),
    );
  } else d.setDate(d.getDate() + (repeat === "WEEKLY" ? 7 : 1));
  return dateOf(d);
}
export function dates(r: R, start: string, end: string) {
  const out: string[] = [];
  if (!r.date) return out;
  let d = r.date;
  if (r.repeat === "DAILY" && d < start) d = start;
  while (d < end) {
    if (d >= start) out.push(d);
    if (!r.repeat) break;
    const n = advance(d, r.repeat);
    if (n <= d) break;
    d = n;
  }
  return out;
}
export function occurs(r: R, d: string) {
  return dates(r, d, advance(d, "")).length > 0;
}
