import {
  Mail,
  Lightbulb,
  GitBranch,
  Files,
  Bot,
  Compass,
  Bell,
  Palette,
  LayoutDashboard,
  ListChecks,
  CalendarDays,
  FolderKanban,
  NotebookText,
  Users,
  Settings,
  Inbox,
  CalendarCheck,
  Pin,
  type LucideIcon,
} from "lucide-react";
export type RecordItem = {
  id: string;
  type: string;
  title: string;
  date: string;
  time: string;
  project: string;
  body: string;
  done: boolean;
  color: string;
  star: boolean;
  priority: string;
  folder?:string; links?:string[];identities?:string[];
  meta?: Record<string, string>;
  files?: { name: string; data: string }[];
  demo?: boolean;
  status?: string;
  person?: string;
  parent?: string;
  tags?: string;
  checklist?: string;
  comments?: string;
  history?: string[];
  depends?: string;
  repeat?: string;
  alarm?: string;
  fired?: string;
  calendar?: string;
  details?: string;
  place?: string;
  endDay?: string;
  allDay?: boolean;
  link?: string;
  milestone?: string;
};
export type Module = {
  id: string;
  title: string;
  icon: LucideIcon;
  singular?: string;
  key?: string;
  view?: (id: string) => React.ReactNode;
  commands?: Record<string, () => void>;
};
export const modules: Module[] = [];
export function register(m: Module) {
  if (modules.some((x) => x.id === m.id)) throw Error(m.id);
  modules.push(m);
}
register({ id: "home", title: "Мой день", icon: LayoutDashboard, key: "1" });
register({
  id: "tasks",
  title: "Задачи",
  icon: ListChecks,
  singular: "задачу",
  key: "2",
});
register({
  id: "calendar",
  title: "Календарь",
  icon: CalendarDays,
  singular: "событие",
  key: "3",
});
register({
  id: "projects",
  title: "Проекты",
  icon: FolderKanban,
  singular: "проект",
  key: "4",
});
register({
  id: "notes",
  title: "Заметки",
  icon: NotebookText,
  singular: "заметку",
  key: "5",
});
register({
  id: "people",
  title: "Люди",
  icon: Users,
  singular: "контакт",
  key: "6",
});
register({
  id: "reminders",
  title: "Напоминания",
  icon: Bell,
  singular: "напоминание",
  key: "7",
});
register({ id: "ideas", title: "Идеи", icon: Lightbulb, singular: "идею" });
register({ id: "documents", title: "Документы", icon: Files });
register({ id: "mail", title: "Почта", icon: Mail });
register({ id: "repos", title: "Репозитории", icon: GitBranch });
const defaultOrder = [
  "home",
  "tasks",
  "calendar",
  "mail",
  "projects",
  "people",
  "notes",
  "ideas",
  "documents",
  "repos",
  "reminders",
];
modules.sort((a, b) => defaultOrder.indexOf(a.id) - defaultOrder.indexOf(b.id));
export const pages: Module[] = [
  ...modules,
  {id:"folders",title:"Папки проектов",icon:Files},
  { id: "assistant", title: "Ассистент", icon: Bot },
  { id: "explorer", title: "Проводник объектов", icon: Compass },
  { id: "kit", title: "UI Kit", icon: Palette },
  { id: "settings", title: "Настройки", icon: Settings, key: "," },
  { id: "inbox", title: "Входящие", icon: Inbox },
  { id: "today", title: "Сегодня", icon: CalendarCheck },
  { id: "stars", title: "Избранное", icon: Pin },
];
export const day = (offset = 0) => {
  let d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString("sv-SE");
};
export const colors = ["#659fff", "#b594ff", "#58c9a7", "#efa958", "#ef7880"];
export function item(
  type: string,
  title: string,
  project = "",
  time = "",
  body = "",
  priority = "",
  color = colors[0],
): RecordItem {
  return {
    id: crypto.randomUUID(),
    title,
    type,
    project,
    time,
    body,
    color,
    priority,
    date: ["tasks", "calendar", "reminders"].includes(type) ? day() : "",
    done: false,
    star: false,
  };
}
export function seed() {
  const projects = [
    "Personal Studio",
    "Исследования",
    "Преподавание",
    "Личное",
  ].map((s, i) => item("projects", s, "", "", "", "", colors[i]));
  const [a, b, c, d] = projects.map((p) => p.id);
  return [
    ...projects,
    {
      ...item("reminders", "Проверить отчёты по практике", c, "10:30"),
      date: day(1),
    },
    {
      ...item("reminders", "Отправить тезисы на конференцию", b, "15:00"),
      date: day(2),
    },
    {
      ...item(
        "tasks",
        "Согласовать план исследования",
        b,
        "14:00",
        "",
        "Высокий",
      ),
      date: day(-1),
    },

    item("tasks", "Проверить архитектуру модулей", a, "09:30", "", "Высокий"),
    item(
      "tasks",
      "Подготовить материалы к семинару",
      c,
      "11:00",
      "",
      "Высокий",
    ),
    item("tasks", "Обновить обзор литературы", b, "14:00", "", "Средний"),
    item("tasks", "Провести ревью интерфейса", a, "16:30", "", "Средний"),
    item("tasks", "Записаться в бассейн", d, "18:00"),
    { ...item("tasks", "Разобрать входящие письма", d, "08:30"), done: true },
    {
      ...item("calendar", "Планирование спринта", a, "10:00", "10:45"),
      calendar: "Рабочий",
    },
    {
      ...item("calendar", "Семинар по машинному обучению", c, "12:00", "13:30"),
      calendar: "Университет",
    },
    {
      ...item("calendar", "Обсуждение статьи", b, "15:00", "16:00"),
      calendar: "Исследования",
    },
    item(
      "notes",
      "Архитектура Personal Studio",
      a,
      "",
      "Модули регистрируют команды и представления.",
    ),
    item(
      "notes",
      "План экспериментов",
      b,
      "",
      "Сравнить модели на контрольной выборке.",
    ),
    item("notes", "Тезисы к семинару", c, "", "Метрики качества и валидация."),
    item("people", "Анна Смирнова", b, "", "Научный руководитель"),
  ];
}
