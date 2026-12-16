import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = dirname(fileURLToPath(import.meta.url));
const norm = path => path.split(sep).join("/");
function sources(dir) {
  return readdirSync(join(root, dir), {withFileTypes: true}).flatMap(entry => {
    const path = dir + "/" + entry.name;
    return entry.isDirectory() ? sources(path) : /\.tsx?$/.test(path) && !path.endsWith(".d.ts") ? [path] : [];
  });
}
function dependencyNames(source, path) {
  const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true,
    path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const names = new Set();
  function add(node) {
    if (node && ts.isStringLiteralLike(node)) names.add(node.text);
    else names.add("<dynamic>");
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) add(node.moduleSpecifier);
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      add(node.moduleReference.expression);
    } else if (ts.isImportTypeNode(node)) {
      if (ts.isLiteralTypeNode(node.argument)) add(node.argument.literal);
      else names.add("<dynamic>");
    } else if (ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
       (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
      add(node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return [...names];
}
function target(path, name) {
  if (!name.startsWith(".")) return name;
  const candidate = resolve(root, dirname(path), name);
  for (const f of [candidate, candidate + ".ts", candidate + ".tsx",
    join(candidate, "index.ts"), join(candidate, "index.tsx")]) {
    if (/\.tsx?$/.test(f) && existsSync(f)) return norm(relative(root, f));
  }
  return "<unresolved:" + name + ">";
}
function edges(path) {
  return dependencyNames(readFileSync(join(root, path), "utf8"), path).map(name => target(path, name));
}
const isCore = path => path.startsWith("domain/") || path.startsWith("contracts/") ||
  path === "workspace_delta.ts" || path === "workbench/policies.ts";

function pureAllowed(from, to) {
  if (from.startsWith("contracts/")) return to.startsWith("contracts/");
  if (from.startsWith("domain/")) return to.startsWith("domain/") || to.startsWith("contracts/");
  if (from === "workspace_delta.ts") return to.startsWith("contracts/");
  return false;
}
const allowed = {
  "workbench/preferences-storage.ts": ["react"],
  "workbench/preferences.ts": ["react", "model.tsx", "workbench/preferences-storage.ts"],
  "workbench/notifications.ts": ["workbench/preferences-storage.ts", "workbench/policies.ts"],
  "workbench/navigation.ts": ["react", "dockview-react", "model.tsx", "workbench/preferences-storage.ts", "workbench/preferences.ts", "workbench/policies.ts"],
  "workbench/shortcuts.ts": ["react", "model.tsx", "workbench/policies.ts"],
  "integrations/store.ts": ["react", "storage.ts", "model.tsx", "contracts/workspace.ts"],
  "integrations/cache-page.ts": ["react", "storage.ts", "integrations/store.ts"],
  "storage.ts": ["react", "model.tsx", "contracts/workspace.ts", "workspace_delta.ts"],
  "model.tsx": ["lucide-react", "contracts/workspace.ts"],
};
function cycles(graph) {
  const active = new Set(), visited = new Set(), stack = [], result = [];
  function visit(path) {
    if (active.has(path)) {
      result.push([...stack.slice(stack.indexOf(path)), path].join(" -> "));
      return;
    }
    if (visited.has(path)) return;
    visited.add(path);
    active.add(path);
    stack.push(path);
    for (const next of graph.get(path) || []) if (graph.has(next)) visit(next);
    stack.pop();
    active.delete(path);
  }
  for (const path of graph.keys()) visit(path);
  return result;
}

test("architecture scanner recognizes static, re-export, type and dynamic imports", () => {
  const source = 'import type {X} from "./x"; export {Y} from "./y"; type T = import("./t").T; import("./lazy"); require("./old"); import(name);';
  assert.deepEqual(dependencyNames(source, "sample.ts"), ["./x","./y","./t","./lazy","./old","<dynamic>"]);
  assert.ok(pureAllowed("domain/records.ts", "contracts/workspace.ts"));
  assert.ok(!pureAllowed("domain/records.ts", "react"));
  assert.ok(!pureAllowed("contracts/workspace.ts", "domain/records.ts"));
  assert.deepEqual(cycles(new Map([["a",["b"]],["b",["a"]]])), ["a -> b -> a"]);
});

test("domain and contracts are independent of UI, persistence and network", () => {
  for (const path of [...sources("domain"), ...sources("contracts"), "workspace_delta.ts", "workbench/policies.ts"]) {
    for (const to of edges(path)) assert.ok(pureAllowed(path, to), path + " -> " + to);
  }
});

test("isolated workbench and integration adapters depend only on declared boundaries", () => {
  for (const [path, targets] of Object.entries(allowed)) {
    for (const to of edges(path)) assert.ok(targets.includes(to), path + " -> " + to);
  }
});

test("protected core and adapter graph has no cycles", () => {
  const paths = [...sources("domain"), ...sources("contracts"), "workspace_delta.ts",
    "workbench/policies.ts", ...Object.keys(allowed)];
  const graph = new Map(paths.map(path => [path, edges(path)]));
  assert.deepEqual(cycles(graph), []);
});
