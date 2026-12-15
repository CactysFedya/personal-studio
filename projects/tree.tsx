import { useEffect, useRef, useState } from "react";
import {
  Folder,
  FolderPlus,
  Plus,
  ChevronRight,
  ChevronDown,
  Briefcase,
  BookOpen,
  Code2,
  Star,
  Boxes,
  GitBranch,
  FlaskConical,
  Ellipsis,
} from "lucide-react";
import { colors, type RecordItem as R } from "../model";
import { useStudio, saved } from "../workbench/controller";
import {
  Button,
  IconButton,
  SearchInput,
  InspectorSection,
  Checkbox,
} from "../ui";
import { moveAllowed, path, linked } from "./links";
import { popup } from "../workbench/rows";
import { MarkdownEditor } from "./markdown";
import { ProjectList } from "../modules/projects/list";
import { RepoPicker } from "../integrations/picker";
const icons = {
  Папка: Folder,
  Работа: Briefcase,
  Код: Code2,
  Книга: BookOpen,
  Наука: FlaskConical,
  Проект: Boxes,
};
export function Glyph({ r }: { r: R }) {
  const Icon =
    icons[r.meta?.icon as keyof typeof icons] ||
    (r.type === "folders" ? Folder : Boxes);
  return <Icon style={{ color: r.color }} />;
}
type Edit = { r: R; change: (patch: Partial<R>) => void };
function Placement({ r, change }: Edit) {
  const s = useStudio();
  return (
    <>
      <span>
        Папка
        <select
          aria-label="Родительская папка"
          value={r.folder || ""}
          onChange={(e) => change({ folder: e.target.value })}
        >
          <option value="">Корень</option>
          {s.data
            .filter((x) => x.type === "folders" && moveAllowed(s.data, r, x.id))
            .map((x) => (
              <option key={x.id} value={x.id}>
                {path(s.data, x)} / {x.title}
              </option>
            ))}
        </select>
      </span>
      <span>
        Значок
        <select
          aria-label="Значок"
          value={r.meta?.icon || (r.type === "folders" ? "Папка" : "Проект")}
          onChange={(e) =>
            change({ meta: { ...r.meta, icon: e.target.value } })
          }
        >
          {Object.keys(icons).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </span>
      <span>
        Цвет
        <input
          type="color"
          aria-label="Цвет"
          value={r.color || colors[0]}
          onChange={(e) => change({ color: e.target.value })}
        />
      </span>
    </>
  );
}
export function ProjectProperties({ r }: { r: R }) {
  const s = useStudio(),
    folder = r.type === "folders";
  return (
    <InspectorSection title={folder ? "Папка" : "Проект"}>
      <span>
        Название
        <input
          aria-label="Название"
          value={r.title}
          onChange={(e) => {
            if (e.target.value.trim()) s.update(r, { title: e.target.value });
          }}
        />
      </span>
      <Placement r={r} change={(patch) => s.update(r, patch)} />
      <span>
        Порядок
        <input
          aria-label="Порядок"
          type="number"
          value={r.meta?.order || ""}
          onChange={(e) =>
            s.update(r, { meta: { ...r.meta, order: e.target.value } })
          }
        />
      </span>
      {folder ? (
        <span>
          Архив
          <Checkbox
            checked={r.done}
            onChange={(e) => s.update(r, { done: e.target.checked })}
          />
        </span>
      ) : (
        <>
          <span>
            Начало
            <input
              type="date"
              value={r.meta?.start || ""}
              onChange={(e) =>
                s.update(r, { meta: { ...r.meta, start: e.target.value } })
              }
            />
          </span>
          <span>
            Приоритет
            <select
              value={r.priority}
              onChange={(e) => s.update(r, { priority: e.target.value })}
            >
              <option value="">Обычный</option>
              <option>Высокий</option>
              <option>Низкий</option>
            </select>
          </span>
          {s.data
            .filter(
              (x) => x.meta?.kind === "repository" && r.links?.includes(x.id),
            )
            .map((x) => (
              <button key={x.id} onClick={() => s.open(x.id)}>
                {x.title}
              </button>
            ))}
        </>
      )}
    </InspectorSection>
  );
}
export function ProjectDialog({ initial }: { initial: R }) {
  const s = useStudio(),
    [r, set] = useState(initial),
    d = useRef<HTMLDialogElement>(null),
    folder = r.type === "folders";
  useEffect(() => {
    const el = d.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const close = () => s.composeProject(null);
  const change = (patch: Partial<R>) => set((prev) => ({ ...prev, ...patch }));
  function submit() {
    if (!r.title.trim() || !moveAllowed(s.data, r, r.folder || "")) return;
    const rec: R = {
      ...r,
      title: r.title.trim(),
      meta: { ...r.meta, modified: new Date().toISOString() },
    };
    s.setData((old) => [rec, ...old]);
    s.open(rec.id, false, rec.title);
    s.inspect(rec.id, rec.id);
    s.notify("Создание • " + rec.title);
    close();
    const repo = rec.links?.[0];
    if (repo)
      void s.git.sync(
        repo,
        rec.meta?.importKinds?.split(",").filter(Boolean),
        rec.meta?.auto === "1",
      );
  }
  return (
    <dialog
      className="composer"
      ref={d}
      onCancel={close}
      aria-label={folder ? "Новая папка" : "Новый проект"}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h3>
          <Glyph r={r} />
          {folder ? "Новая папка" : "Новый проект"}
        </h3>
        <input
          placeholder="Название"
          autoFocus
          required
          value={r.title}
          onChange={(e) => change({ title: e.target.value })}
        />
        <div className="pair">
          <Placement r={r} change={change} />
        </div>
        {!folder && <RepoPicker r={r} change={change} />}
        <details>
          <summary>Дополнительно</summary>
          <textarea
            placeholder="Описание Markdown"
            value={r.body}
            onChange={(e) => change({ body: e.target.value })}
          />
          {!folder && (
            <div className="pair">
              <label>
                Статус
                <select
                  value={r.status}
                  onChange={(e) => change({ status: e.target.value })}
                >
                  <option>В очереди</option>
                  <option>В работе</option>
                </select>
              </label>
              <label>
                Теги
                <input
                  value={r.tags || ""}
                  onChange={(e) => change({ tags: e.target.value })}
                />
              </label>
              <label>
                Начало
                <input
                  type="date"
                  value={r.meta?.start || ""}
                  onChange={(e) =>
                    change({ meta: { ...r.meta, start: e.target.value } })
                  }
                />
              </label>
              <label>
                Срок
                <input
                  type="date"
                  value={r.date}
                  onChange={(e) => change({ date: e.target.value })}
                />
              </label>
            </div>
          )}
        </details>
        <div className="bar">
          <i />
          <Button type="button" onClick={close}>
            Отмена
          </Button>
          <Button className="primary" type="submit" disabled={!r.title.trim()}>
            Создать
          </Button>
        </div>
      </form>
    </dialog>
  );
}
export const treeMenu = (s: ReturnType<typeof useStudio>, r: R) => {
  const create: Record<string, () => void> = {};
  if (r.type === "folders") {
    create["Новая папка"] = () =>
      s.add("folders", "", undefined, { folder: r.id });
    create["Новый проект"] = () =>
      s.add("projects", "", undefined, { folder: r.id });
  }
  return {
    ...create,
    Свойства: () => s.showProps(r.id),
    Переименовать: () => {
      const title = prompt("Новое название", r.title)?.trim();
      if (title) s.update(r, { title });
    },
    [r.done ? "Вернуть из архива" : "В архив"]: () =>
      s.update(r, { done: !r.done }),
  };
};
export function ProjectSide() {
  const s = useStudio(),
    [q, Q] = useState(""),
    [fold, save] = saved<string[]>("collapsedProjects", []),
    [archive, A] = saved("showArchived", false);
  const current = s.get(s.active),
    folder = current?.type === "folders" ? current.id : current?.folder || "";
  const nodes = s.data
    .filter((r) => ["projects", "folders"].includes(r.type))
    .sort(
      (a, b) =>
        Number(a.meta?.order || 0) - Number(b.meta?.order || 0) ||
        Number(a.type !== "folders") - Number(b.type !== "folders") ||
        a.title.localeCompare(b.title),
    );
  const visible = nodes.filter((x) => archive || !x.done || x.star || q);
  function drop(e: React.DragEvent, folder: string) {
    e.preventDefault();
    e.stopPropagation();
    const r = s.get(e.dataTransfer.getData("studio/tree"));
    if (r && nodes.includes(r) && moveAllowed(s.data, r, folder)) {
      s.update(r, { folder });
      save(fold.filter((id) => id !== folder));
    }
  }
  function tree(parent: string, depth = 0): React.ReactNode {
    return visible
      .filter((x) =>
        q
          ? x.title.toLowerCase().includes(q.toLowerCase())
          : (x.folder || "") === parent,
      )
      .map((r) => {
        const isFolder = r.type === "folders",
          closed = fold.includes(r.id);
        return (
          <div key={r.id}>
            <div
              className={
                "branch treeNode " + (s.active === r.id ? "selected" : "")
              }
              style={{ paddingLeft: 4 + depth * 12 }}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("studio/tree", r.id)}
              onDragOver={(e) => {
                if (isFolder) e.preventDefault();
              }}
              onDrop={(e) => isFolder && drop(e, r.id)}
              onContextMenu={(e) => popup(e, r.id, s)}
            >
              {isFolder && !q && (
                <button
                  title={closed ? "Развернуть" : "Свернуть"}
                  onClick={() =>
                    save(
                      closed ? fold.filter((x) => x !== r.id) : [...fold, r.id],
                    )
                  }
                >
                  {closed ? <ChevronRight /> : <ChevronDown />}
                </button>
              )}
              <button title={r.title} onClick={() => s.open(r.id)}>
                <Glyph r={r} />
                <span>{r.title}</span>
                {r.star && <Star />}
                {r.links?.some((id) => id.startsWith("github:repo:")) && (
                  <GitBranch />
                )}
              </button>
            </div>
            {isFolder && !closed && !q && tree(r.id, depth + 1)}
          </div>
        );
      });
  }
  return (
    <>
      <div className="bar treeControls">
        <SearchInput
          placeholder="Поиск проектов"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <IconButton
          title="Новая папка"
          onClick={() => s.add("folders", "", undefined, { folder })}
        >
          <FolderPlus />
        </IconButton>
        <IconButton
          title="Создать проект"
          onClick={() => s.add("projects", "", undefined, { folder })}
        >
          <Plus />
        </IconButton>
        <IconButton
          title="Команды проектов"
          onClick={() => s.palette("commands")}
        >
          <Ellipsis />
        </IconButton>
      </div>
      {["Все", "Избранное", "Активные", "Архив"].map((x) => (
        <button
          key={x}
          className={
            "branch " +
            (s.active === "projects" && (s.filters.projects || "Все") === x
              ? "selected"
              : "")
          }
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => drop(e, "")}
          onClick={() => {
            A(x === "Архив");
            s.navigate("projects", x);
          }}
        >
          {x === "Все" ? "Все проекты" : x}
        </button>
      ))}
      <h3 onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, "")}>
        Папки и проекты
      </h3>
      {tree("")}
      {s.filters.projects === "Избранное" &&
        nodes
          .filter((x) => x.star && x.type === "folders")
          .map((x) => (
            <button key={x.id} onClick={() => s.open(x.id)}>
              <Star />
              {x.title}
            </button>
          ))}
    </>
  );
}
export function FolderCard({ r }: { r: R }) {
  const s = useStudio(),
    kids = s.data.filter((x) => x.folder === r.id),
    projects = kids.filter((x) => x.type === "projects"),
    tasks = s.data.filter(
      (x) =>
        x.type === "tasks" && !x.done && projects.some((p) => linked(p, x)),
    );
  return (
    <>
      <p>{path(s.data, r)}</p>
      <div className="heading">
        <Glyph r={r} />
        <h1>{r.title}</h1>
        <i />
        <Button
          onClick={() => s.add("folders", "", undefined, { folder: r.id })}
        >
          Новая папка
        </Button>
        <Button
          onClick={() => s.add("projects", "", undefined, { folder: r.id })}
        >
          Новый проект
        </Button>
        <Button onClick={() => s.showProps(r.id)}>Свойства</Button>
      </div>
      <p>
        Проектов {projects.length} · Открыто задач {tasks.length} · Ближайший
        срок{" "}
        {tasks
          .map((x) => x.date)
          .filter(Boolean)
          .sort()[0] || "—"}
      </p>
      <MarkdownEditor r={r} />
      {kids
        .filter((x) => x.type === "folders")
        .map((x) => (
          <button key={x.id} onClick={() => s.open(x.id)}>
            <Folder />
            {x.title}
          </button>
        ))}
      <ProjectList rows={projects} />
    </>
  );
}
