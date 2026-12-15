import { useGit } from "../integrations/store";
import { useConversation } from "../modules/assistant";
import { createContext, useState, useContext } from "react";
import { modules, item, type RecordItem as R } from "../model";
import { useRecords } from "../storage";
import { advance } from "../modules/dates";
import { prepareTask, insertRecord, validateUpdate, applyRecordUpdate, removeRecord } from "../domain/commands";
import { usePreferences } from "./preferences";
import { useNotifications } from "./notifications";
import { useNavigation } from "./navigation";
import { useShortcuts } from "./shortcuts";
export { saved } from "./preferences-storage";

export const Store = createContext<ReturnType<typeof controller>>(null!);
export const useStudio = () => useContext(Store);

export function controller() {
  const conversation = useConversation();
  const [projectDraft, composeProject] = useState<R | null>(null);
  const [pending, draft] = useState<R | null>(null);
  const settings = usePreferences();
  const {
    prefs, pref, widgets, setWidgets, demo, setDemo, mode, setMode,
    customTheme, setCustom, light, theme, order, reorder, pins, pin,
    left, L, right, B, bottom, D, hidden, hide, filters, filter,
    off, hideCalendar, focus, focusDay, presets, save, profiles, setProfiles,
  } = settings;
  const { logs, log, unread, count, notify } = useNotifications();
  const [local, setData, status, dirty] = useRecords(demo);
  const git = useGit(local, notify), data = git.data;
  const {
    recent, selected, select, peek, preview, properties, showProps,
    assistant, chat, closed, restore, tabIds, owner, target,
    inspect, browse, navigate, active, menu, M, query, Q, context, C,
    get, page, title, open, palette, split, ready, ref,
  } = useNavigation(data, settings, update);
  function createTask(r: R, expand = false) {
    const record = prepareTask(r);
    if (!record) return;
    const name = record.title;
    setData((d) => insertRecord(d, record));
    draft(null);
    notify("Создание • " + name);
    if (expand) {
      open(r.id, false, name);
      inspect(r.id, r.id);
    }
  }
  function add(
    type: string,
    project = "",
    date?: string,
    extra: Partial<R> = {},
  ) {
    const r = item(type, "", project);
    if (type === "reminders") {
      const future = new Date(Date.now() + 3600000);
      r.time = future.toTimeString().slice(0, 5);
      r.date = future.toLocaleDateString("sv-SE");
    }
    if (date !== undefined) r.date = date;
    Object.assign(r, extra);
    if (type === "projects" || type === "folders") {
      composeProject(r);
      return;
    }
    if (type === "tasks") {
      draft(r);
      return;
    }
    setData((d) => insertRecord(d, r));
    if (type !== "notes") inspect(r.id, r.id);
    open(r.id, false, r.title || "Без названия");
    notify("Создание • " + title(type));
  }
  function update(r: R, changes: Partial<R>) {
    const error = validateUpdate(r, changes, data);
    if (error === "empty-title") return;
    if (error) {
      const messages = {
        "external-readonly": "Поля GitHub доступны только для чтения",
        "cyclic-link": "Циклическая связь",
        "unfinished-dependency": "Сначала завершите зависимую задачу",
      };
      return alert(messages[error]);
    }
    if (peek === r.id) preview("");
    const context = {
      now: new Date(),
      nextId: () => crypto.randomUUID(),
      advance,
      externalRecord: (type: string) => item(type, ""),
    };
    setData((d) => applyRecordUpdate(d, r, changes, context));
    if (changes.title !== undefined)
      ref.current
        ?.getPanel(r.id)
        ?.api.setTitle(changes.title || "Без названия");
    if (changes.done !== undefined)
      notify((changes.done ? "Завершено • " : "Возвращено • ") + r.title);
  }
  function remove(id: string) {
    if (id.startsWith("github:"))
      return alert("Удаление внешних объектов недоступно");
    const rec = get(id);
    const folder = rec?.type === "folders";
    if (
      !confirm(
        "Удалить «" +
          title(id) +
          "»?" +
          (folder
            ? " Содержимое будет перемещено на уровень выше. Проекты и задачи останутся."
            : " Связанные объекты останутся."),
      )
    )
      return;
    ref.current?.getPanel(id)?.api.close();
    setData((d) => removeRecord(d, id));
    notify("Удалено • " + title(id));
  }
  const commands: Record<string, () => void> = {
    "Проводник объектов": () => open("explorer"),
    Избранное: () => open("stars"),
    "Вернуть закрытую вкладку": restore,
    "Открытые вкладки": () => palette("tabs"),
    Ассистент: () => open("assistant"),
    "Сменить тему": () => theme(!light),
    "Разделить редактор": split,
    Проводник: () => L(left ? 0 : 250),
    Свойства: () => {
      chat(false);
      B(assistant ? right || 286 : right ? 0 : 286);
    },
    Уведомления: () => D(bottom ? 0 : 155),
  };
  commands["Сохранить раскладку"] = () => {
    const name = prompt("Название раскладки")?.trim();
    if (name)
      setProfiles({
        ...profiles,
        [name]: JSON.stringify({
          dock: ref.current!.toJSON(),
          left,
          right,
          bottom,
          order,
        }),
      });
  };
  for (const [name, value] of Object.entries(profiles))
    commands["Раскладка • " + name] = () => {
      const config = JSON.parse(value);
      const layout = config.dock || config;
      if (Object.keys(layout.panels).some((id) => !get(id) && !page(id)))
        return alert("В раскладке есть удалённые записи");
      if (config.dock) {
        L(config.left);
        B(config.right);
        D(config.bottom);
        reorder(config.order);
      }
      ref.current!.fromJSON(layout);
    };
  for (const m of modules) {
    if (m.singular) commands["Создать " + m.singular] = () => add(m.id);
    Object.assign(commands, m.commands);
  }
  useShortcuts({
    blocked: !!(pending || projectDraft),
    escape: () => { showProps(""); M(""); C(null); },
    open, restore, palette, split,
    toggleExplorer: commands.Проводник,
    toggleNotifications: commands.Уведомления,
    createTask: () => add("tasks"),
  });
  return {
    conversation,
    dirty,
    projectDraft,
    composeProject,
    pending,
    draft,
    createTask,
    recent,
    prefs,
    pref,
    widgets,
    setWidgets,
    data,
    git,
    local,
    filters,
    filter,
    selected,
    select,
    peek,
    preview,
    browse,
    properties,
    showProps,
    assistant,
    chat,
    unread,
    count,
    closed,
    restore,
    tabIds,
    off,
    hideCalendar,
    focus,
    focusDay,
    presets,
    save,
    owner,
    target,
    inspect,
    navigate,
    log,
    status,
    setData,
    demo,
    setDemo,
    light,
    mode,
    setMode,
    customTheme,
    setCustom,
    order,
    reorder,
    theme,
    pins,
    pin,
    logs,
    notify,
    left,
    L,
    right,
    B,
    bottom,
    D,
    active,
    menu,
    M,
    query,
    Q,
    context,
    C,
    get,
    page,
    title,
    open,
    add,
    update,
    remove,
    palette,
    commands,
    ready,
    split,
    ref,
    hidden,
    hide,
  };
}
