import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const ast = (path) => ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
test("compatibility entry points contain exports only", () => {
  for (const path of ["modules/cards.tsx", "integrations/views.tsx"]) {
    const source = ast(path);
    assert.ok(source.statements.length > 0);
    assert.ok(source.statements.every(ts.isExportDeclaration), path);
  }
});
test("split feature components do not import the old UI barrels", () => {
  const paths = [
    "modules/tasks/card.tsx", "modules/calendar/card.tsx", "modules/projects/list.tsx",
    "modules/people/cards.tsx", "modules/reminders/cards.tsx", "modules/ideas/cards.tsx",
    "modules/shared/record-fields.tsx",
    ...readdirSync(new URL("integrations/github-ui/", import.meta.url)).filter(p => p.endsWith(".tsx")).map(p => "integrations/github-ui/" + p),
  ];
  for (const path of paths) {
    const source = ast(path);
    for (const statement of source.statements) {
      if (ts.isImportDeclaration(statement)) {
        const name = statement.moduleSpecifier.text;
        assert.ok(!/(^|\/)modules\/cards$|(^|\/)integrations\/views$|^\.\.\/cards$|^\.\.\/views$/.test(name), path + ": " + name);
      }
    }
  }
});
