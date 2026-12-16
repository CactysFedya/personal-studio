import assert from "node:assert/strict";
import { test } from "node:test";
import { prepareTask, insertRecord, validateUpdate, normalizeChanges, applyRecordUpdate, removeRecord } from "./domain/commands.ts";
import {
  isTask, isProject, isFolder, isPerson, taskFromRecord, projectFromRecord,
  folderFromRecord, personFromRecord, projectOverview, canMoveToFolder, linked,
} from "./domain/records.ts";

const record = (id, type, fields = {}) => ({
  id, type, title: id, date: "", time: "", project: "", body: "",
  done: false, color: "", star: false, priority: "", ...fields,
});

test("domain adapters narrow legacy DTOs without mutating personal metadata", () => {
  const task = record("t", "tasks", { person: "p", meta: {participants: "p,q", private: "keep"} });
  assert.ok(isTask(task));
  assert.ok(!isProject(task));
  assert.deepEqual(taskFromRecord(task).assigneeIds, ["p", "q"]);
  assert.equal(task.meta.private, "keep");
  const person = record("p", "people", {identities: ["github:user:7"]});
  assert.ok(isPerson(person));
  const model = personFromRecord(person);
  assert.deepEqual(model.externalIdentities, ["github:user:7"]);
  assert.notEqual(model.externalIdentities, person.identities);
  const project = record("a", "projects", {folder: "f", links: ["p"]});
  assert.equal(projectFromRecord(project).folderId, "f");
  const folder = record("f", "folders", {folder: "root"});
  assert.ok(isFolder(folder));
  assert.equal(folderFromRecord(folder).parentFolderId, "root");
});

test("project overview aggregates direct, linked and GitHub tasks once", () => {
  const p = record("project", "projects", {links: ["linked", "github:repo:1"]});
  const direct = record("direct", "tasks", {project: p.id, person: "a", date: "2026-01-01"});
  const indirect = record("linked", "tasks", {done: true, date: "2026-01-01"});
  const external = record("github:issues:1:2", "tasks", {meta: {repository: "github:repo:1", participants: "a,b"}});
  const unrelated = record("other", "tasks", {date: "2026-01-01"});
  const a = record("a", "people"), b = record("b", "people"), c = record("c", "people");
  const result = projectOverview(p, [p, direct, indirect, external, unrelated, a, b, c], "2026-02-01");
  assert.deepEqual(result.summary, {open: 2, completed: 1, overdue: 1, people: 2});
  assert.deepEqual(result.tasks.map(t => t.id), ["direct", "linked", external.id]);
  assert.deepEqual(result.people.map(t => t.id), ["a", "b"]);
  assert.equal(linked(p, p), false);
});

test("folder movement rejects cycles and non-folder targets", () => {
  const records = [record("a", "folders"), record("b", "folders", {folder: "a"}), record("p", "projects")];
  assert.ok(canMoveToFolder(records, "p", "b"));
  assert.ok(canMoveToFolder(records, "b", ""));
  assert.ok(!canMoveToFolder(records, "a", "b"));
  assert.ok(!canMoveToFolder(records, "a", "a"));
  assert.ok(!canMoveToFolder(records, "a", "p"));
  assert.ok(!canMoveToFolder(records, "a", "missing"));
});

const context = {
  now: new Date("2026-02-01T12:00:00Z"),
  nextId: () => "next",
  advance: (date, repeat) => {
    assert.equal(repeat, "DAILY");
    return "2026-02-02";
  },
  externalRecord: (type) => record("overlay", type),
};

test("task creation trims, rejects empty titles and avoids duplicate ids", () => {
  const draft = record("t", "tasks", {title: "  Research  "});
  const task = prepareTask(draft);
  assert.equal(task.title, "Research");
  assert.equal(draft.title, "  Research  ");
  assert.equal(prepareTask(record("a", "tasks", {title: "  "})), null);
  assert.equal(prepareTask(record("a", "people")), null);
  const rows = insertRecord([], task);
  assert.equal(insertRecord(rows, task), rows);
});

test("domain validation protects external fields, both cycle types and dependencies", () => {
  const a = record("a", "tasks"), b = record("b", "tasks", {parent: "a", depends: "a"});
  assert.equal(validateUpdate(a, {title: " "}, [a,b]), "empty-title");
  assert.equal(validateUpdate(a, {parent: "b"}, [a,b]), "cyclic-link");
  assert.equal(validateUpdate(a, {depends: "b"}, [a,b]), "cyclic-link");
  assert.equal(validateUpdate(a, {parent: "free", depends: "b"}, [a,b]), "cyclic-link");
  assert.equal(validateUpdate(b, {done: true}, [a,b]), "unfinished-dependency");
  const remote = record("github:issues:1:2", "tasks");
  assert.equal(validateUpdate(remote, {done: true}, []), "external-readonly");
  assert.equal(validateUpdate(remote, {priority: "Высокий"}, []), null);
});

test("update preserves unrelated records, metadata and original command", () => {
  const a = record("a", "tasks", {meta: {private: "keep"}, history: ["old"]});
  const b = record("b", "people");
  const change = {done: true};
  const next = applyRecordUpdate([a,b], a, change, context);
  assert.equal(next[0].status, "Готово");
  assert.equal(next[0].done, true);
  assert.equal(next[0].meta.private, "keep");
  assert.equal(next[0].meta.modified, context.now.toISOString());
  assert.equal(next[0].history.length, 2);
  assert.equal(next[1], b);
  assert.equal(a.done, false);
  assert.deepEqual(change, {done: true});
  assert.equal(normalizeChanges({done: false}).status, "В очереди");
});

test("external edits persist only the local overlay", () => {
  const remote = record("github:issues:1:2", "tasks", {title: "Remote title", body: "Remote body"});
  const rows = [];
  assert.equal(applyRecordUpdate(rows, remote, {done: true}, context), rows);
  const next = applyRecordUpdate(rows, remote, {priority: "Высокий"}, context);
  assert.equal(next[0].id, remote.id);
  assert.equal(next[0].priority, "Высокий");
  assert.notEqual(next[0].title, remote.title);
  assert.notEqual(next[0].body, remote.body);
});

test("recurring completion creates one open next occurrence", () => {
  const task = record("t", "tasks", {repeat: "DAILY", date: "2026-02-01",
    alarm: "2026-02-01T09:00", fired: "2026-02-01T09:00"});
  const next = applyRecordUpdate([task], task, {done: true}, context);
  assert.equal(next.length, 2);
  assert.equal(next[0].id, "next");
  assert.equal(next[0].date, "2026-02-02");
  assert.equal(next[0].alarm, "2026-02-02T09:00");
  assert.equal(next[0].done, false);
  assert.equal(next[0].fired, undefined);
  assert.equal(next[0].status, "В очереди");
  assert.equal(next[1].done, true);
  assert.equal(applyRecordUpdate(next, task, {done: true}, context).length, 2);
});

test("folder removal reparents children and cleans links without deleting them", () => {
  const parent = record("root", "folders");
  const folder = record("f", "folders", {folder: "root"});
  const p = record("p", "projects", {folder: "f", links: ["f","x"]});
  const t = record("t", "tasks", {project: "p", link: "f"});
  const x = record("x", "people");
  const result = removeRecord([parent,folder,p,t,x], "f");
  assert.deepEqual(result.map(r => r.id), ["root","p","t","x"]);
  assert.equal(result[1].folder, "root");
  assert.deepEqual(result[1].links, ["x"]);
  assert.equal(result[2].link, "");
  assert.equal(result[2].project, "p");
  assert.equal(result[3], x);
  assert.equal(removeRecord(result, "github:issues:1:2"), result);
});
