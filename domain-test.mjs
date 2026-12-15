import assert from "node:assert/strict";
import { test } from "node:test";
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
