import { ProjectWorkspace } from "../projects/workspace";
import {
  ProjectSide,
  FolderCard,
  ProjectProperties,
  treeMenu,
} from "../projects/tree";
import { RepoList, RepoSide } from "../integrations/github-ui/catalog";
import { RepoCard } from "../integrations/github-ui/repository";
import { Message, Inbox } from "../modules/inbox";
import { Repositories, RepositoryItem } from "../modules/repositories";
import type { ComponentType } from "react";
import { pages, type RecordItem as R } from "../model";
import type { useStudio } from "./controller";
import { Agenda, CalendarSide } from "../modules/calendar";
import { Planner } from "../modules/planner";
import { Preferences } from "../modules/settings";
import { Fields } from "../modules/properties";
import { Dashboard } from "../modules/dashboard";
import { Kit } from "../ui";
import { TaskCard } from "../modules/tasks/card";
import { EventCard } from "../modules/calendar/card";
import { PersonCard, People } from "../modules/people/cards";
import { ReminderCard, Timeline } from "../modules/reminders/cards";
import { IdeaCard, Ideas } from "../modules/ideas/cards";
import { NoteCard, Notes, DocumentCard, Documents } from "../modules/library";
import { Navigation, Assistant, Explorer } from "./panels";
type Studio = ReturnType<typeof useStudio>;
type Definition = {
  view: ComponentType;
  side?: ComponentType;
  card?: ComponentType<{ r: R }>;
  inspector?: ComponentType<{ r: R }>;
  ready?: boolean;
  filters?: string[];
  menu?: (s: Studio, r: R) => Record<string, () => void>;
  settings?: string;
  opening?: "preview" | "select" | "open";
  local?: Record<string, (s: Studio) => void>;
};
const registry = new Map<string, Definition>();
export function registerWorkspace(id: string, d: Definition) {
  if (registry.has(id) || !pages.some((p) => p.id === id)) throw Error(id);
  registry.set(id, {
    side: Navigation,
    ready: true,
    opening: "open",
    settings: "Модули",
    ...d,
  });
}
export const moduleFor = (id: string) => registry.get(id);
const remind = (s: Studio, r: R) => ({
  Напомнить: () =>
    s.add("reminders", r.project, undefined, { link: r.id, title: r.title }),
});
registerWorkspace("home", { view: Dashboard });
registerWorkspace("tasks", {
  view: () => <Planner type="tasks" />,
  card: TaskCard,
  inspector: Fields,
  opening: "select",
  filters: [
    "Все",
    "Входящие",
    "Сегодня",
    "Предстоящие",
    "Просроченные",
    "Завершённые",
  ],
  menu: remind,
  local: {
    "Показать просроченные": (s) => s.navigate("tasks", "Просроченные"),
  },
});
registerWorkspace("calendar", {
  view: Agenda,
  card: EventCard,
  side: CalendarSide,
  inspector: Fields,
  menu: remind,
  settings: "Календари",
});
registerWorkspace("folders", {
  view: () => <Planner type="projects" />,
  side: ProjectSide,
  card: FolderCard,
  inspector: ProjectProperties,
  menu: treeMenu,
});
registerWorkspace("projects", {
  view: () => <Planner type="projects" />,
  card: ProjectWorkspace,
  side: ProjectSide,
  inspector: Fields,
  filters: ["Все", "Активные", "Избранное", "Архив"],
  menu: (s, r) => ({ ...remind(s, r), ...treeMenu(s, r) }),
});
registerWorkspace("people", {
  view: People,
  card: PersonCard,
  inspector: Fields,
  filters: ["Все", "Студент", "Дипломник", "Сотрудник", "Коллега", "Контакт"],
  menu: remind,
});
registerWorkspace("reminders", {
  view: Timeline,
  card: ReminderCard,
  inspector: Fields,
  filters: [
    "Все",
    "Сегодня",
    "Предстоящие",
    "Повторяющиеся",
    "Сработавшие",
    "Завершённые",
  ],
});
registerWorkspace("notes", {
  view: Notes,
  card: NoteCard,
  inspector: Fields,
  opening: "preview",
  filters: ["Все", "Избранное", "Шаблоны"],
  menu: remind,
});
registerWorkspace("ideas", {
  view: Ideas,
  card: IdeaCard,
  inspector: Fields,
  filters: [
    "Все",
    "Входящие",
    "На рассмотрении",
    "Запланировано",
    "В работе",
    "Архив",
  ],
});
registerWorkspace("documents", {
  view: Documents,
  card: DocumentCard,
  inspector: Fields,
  filters: ["Все", "Недавние", "Избранное"],
  opening: "preview",
});
registerWorkspace("mail", {
  view: Inbox,
  card: Message,
  inspector: Fields,
  menu: remind,
  filters: [
    "Все входящие",
    "Непрочитанные",
    "Избранные",
    "Отправленные",
    "Черновики",
    "Корзина",
    "Архив",
  ],
  settings: "Почтовые аккаунты",
});
registerWorkspace("repos", {
  view: RepoList,
  side: RepoSide,
  card: RepoCard,
  inspector: Fields,
  menu: remind,
  filters: ["GitHub", "GitLab", "Избранное"],
  settings: "GitHub",
});
registerWorkspace("assistant", {
  view: Assistant,
  ready: false,
  settings: "ИИ",
});
registerWorkspace("settings", {
  view: Preferences,
  filters: [
    "Общие",
    "Оформление",
    "Цветовые темы",
    "Типографика",
    "Рабочее пространство",
    "Панели",
    "Вкладки",
    "Модули",
    "Горячие клавиши",
    "Календари",
    "Интеграции",
    "Почтовые аккаунты",
    "GitHub",
    "GitLab",
    "Синхронизация",
    "ИИ",
    "Уведомления",
    "Хранилище",
    "Безопасность",
    "Резервное копирование",
    "О приложении",
  ],
});
registerWorkspace("kit", { view: Kit });
for (const id of ["stars", "explorer"])
  registerWorkspace(id, {
    view: () => <Explorer favorites={id === "stars"} />,
  });
