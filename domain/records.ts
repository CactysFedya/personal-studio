import type { RecordItem } from "../contracts/workspace";

/** Domain values are independent of React, persistence, and provider clients. */
export type Task = {
  id: string;
  title: string;
  completed: boolean;
  dueDate: string | null;
  projectId: string | null;
  assigneeIds: readonly string[];
};
export type Project = {
  id: string;
  title: string;
  archived: boolean;
  folderId: string | null;
  participantId: string | null;
  linkedIds: readonly string[];
  milestone: string | null;
};
export type ProjectFolder = {
  id: string;
  title: string;
  parentFolderId: string | null;
  archived: boolean;
};
export type Person = {
  id: string;
  name: string;
  externalIdentities: readonly string[];
};

export type TaskRecord = RecordItem & { type: "tasks" };
export type ProjectRecord = RecordItem & { type: "projects" };
export type FolderRecord = RecordItem & { type: "folders" };
export type PersonRecord = RecordItem & { type: "people" };

export const isTask = (r: RecordItem): r is TaskRecord => r.type === "tasks";
export const isProject = (r: RecordItem): r is ProjectRecord => r.type === "projects";
export const isFolder = (r: RecordItem): r is FolderRecord => r.type === "folders";
export const isPerson = (r: RecordItem): r is PersonRecord => r.type === "people";

/** Read adapters: the original DTO remains authoritative for lossless edits. */
export function taskFromRecord(r: TaskRecord): Task {
  return {
    id: r.id, title: r.title, completed: r.done,
    dueDate: r.date || null, projectId: r.project || null,
    assigneeIds: [...new Set([r.person, ...(r.meta?.participants?.split(",") ?? [])]
      .filter((id): id is string => !!id))],
  };
}
export function projectFromRecord(r: ProjectRecord): Project {
  return {
    id: r.id, title: r.title, archived: r.done, folderId: r.folder || null,
    participantId: r.person || null, linkedIds: [...(r.links ?? [])],
    milestone: r.milestone || null,
  };
}
export function folderFromRecord(r: FolderRecord): ProjectFolder {
  return { id: r.id, title: r.title, parentFolderId: r.folder || null, archived: r.done };
}
export function personFromRecord(r: PersonRecord): Person {
  return { id: r.id, name: r.title, externalIdentities: [...(r.identities ?? [])] };
}

/** Preserve every association supported by the legacy workbench. */
export function linked(project: RecordItem, record: RecordItem): boolean {
  return project.id !== record.id && (
    record.project === project.id ||
    project.person === record.id ||
    !!project.links?.includes(record.id) ||
    record.link === project.id ||
    project.link === record.id ||
    !!(record.meta?.repository && project.links?.includes(record.meta.repository))
  );
}

export function projectOverview(project: ProjectRecord, records: readonly RecordItem[], today: string) {
  const model = projectFromRecord(project);
  const items = records.filter((r) => linked(project, r));
  const tasks = items.filter(isTask);
  const taskModels = tasks.map(taskFromRecord);
  const assigned = new Set(taskModels.flatMap((t) => t.assigneeIds));
  const people = records.filter(isPerson).filter((p) => linked(project, p) || assigned.has(p.id));
  const open = tasks.filter((t) => !t.done);
  return {
    model, items, tasks, open, people,
    summary: {
      open: open.length,
      completed: taskModels.filter((t) => t.completed).length,
      overdue: taskModels.filter((t) => !t.completed && t.dueDate !== null && t.dueDate < today).length,
      people: people.length,
    },
  };
}

/** Only actual project folders participate in parent traversal. */
export function canMoveToFolder(records: readonly RecordItem[], recordId: string, target: string): boolean {
  const folders = new Map(records.filter(isFolder).map((r) => [r.id, folderFromRecord(r)]));
  const seen = new Set([recordId]);
  let cursor: string | null = target || null;
  while (cursor) {
    if (seen.has(cursor)) return false;
    seen.add(cursor);
    const folder = folders.get(cursor);
    if (!folder) return false;
    cursor = folder.parentFolderId;
  }
  return true;
}
