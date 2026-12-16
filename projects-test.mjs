import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const tmp = mkdtempSync(join(tmpdir(), "studio-git-"));
const proc = spawn("python3", ["test_git.py", join(tmp, "tmp.sqlite")], {
  stdio: "inherit",
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const cacheReads = [], globalReads = [];
p.on("request", (req) => { if (req.url().includes("/api/git/view")) globalReads.push(new URL(req.url())); });
p.on("request", (req) => { if (req.url().includes("/api/git/rows?")) cacheReads.push(new URL(req.url())); });
const url = "http://127.0.0.1:4386",
  errors = [];
mkdirSync("screens", { recursive: true });
p.setDefaultTimeout(6000);
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
const nav = (x) => p.locator("nav").getByTitle(x, { exact: true }).click();
const side = p.locator("aside:not(.right)");
const ed = p.locator(".editor:visible").first();
const press = (x) => ed.getByText(x, { exact: true }).first().click();
const shot = async (n) => {
  await p.waitForTimeout(250);
  await p.screenshot({ path: "screens/v05-" + n + ".png" });
};
const val = () => p.evaluate(() => JSON.parse(localStorage.items));
const dialog = p.locator("dialog[open]");
async function make(action, title, snap) {
  await side.getByTitle(action, { exact: true }).click();
  await dialog.getByPlaceholder("Название", { exact: true }).fill(title);
  if (snap) await shot(snap);
  await dialog.getByText("Создать", { exact: true }).click();
  await ed.getByRole("heading", { name: title, exact: true }).first().waitFor();
}
try {
  for (let i = 0; i < 80; i++) {
    if (proc.exitCode !== null) throw Error("Server failed");
    if (await fetch(url).catch(() => null)) break;
    await p.waitForTimeout(100);
  }
  await p.goto(url);
  await nav("Проекты");
  await make("Новая папка", "Исследовательская группа", "folder");
  await make("Новая папка", "Программные проекты");
  await make("Создать проект", "Локальный проект", "empty");
  await shot("tree");
  const local = (await val()).find((x) => x.title === "Локальный проект");
  assert.equal(
    (await val()).find((x) => x.id === local.folder).title,
    "Программные проекты",
  );
  await side
    .getByTitle("Локальный проект")
    .dragTo(side.getByTitle("Исследовательская группа"));
  await p.waitForTimeout(200);
  assert.notEqual(
    (await val()).find((x) => x.id === local.id).folder,
    local.folder,
  );
  await nav("Настройки");
  await side.getByText("GitHub", { exact: true }).click();
  await p.getByLabel("Токен GitHub").fill("synthetic-only");
  await press("Подключить");
  await ed.getByText("Отключить", { exact: true }).waitFor();
  assert.equal(
    await p.evaluate(() =>
      JSON.stringify(localStorage).includes("synthetic-only"),
    ),
    false,
  );
  await shot("settings");
  await press("Все репозитории");
  await shot("repos");
  await press("demo-lab/observatory");
  await press("Создать проект");
  await dialog
    .getByPlaceholder("Название", { exact: true })
    .fill("Обсерватория");
  for (const name of ["Ветки", "Коммиты", "CI/CD", "Markdown", "Комментарии"])
    await dialog.getByText(name, { exact: true }).click();
  await shot("from-repo");
  await dialog.getByText("Создать", { exact: true }).click();
  await press("README");
  await ed.getByText("Observatory", { exact: true }).waitFor();
  await shot("overview");
  await press("Локальное");
  await press("Рядом");
  await ed
    .getByLabel("Markdown", { exact: true })
    .fill(
      "# Обсерватория\n\n## Подготовка к релизу\n\n- [x] Согласовать спецификацию\n- [ ] Проверить сборку\n\n```ts\nconst revision = 42\n```",
    );
  await shot("markdown");
  await press("Задачи");
  await press("Управление связями · Задачи");
  const first = ed.locator(".linkList input:enabled:not(:checked)").first();
  await first.check();
  await press("Управление связями · Задачи");
  await shot("tasks");
  await ed
    .locator(".row")
    .filter({ hasText: "Проверить сборку macOS" })
    .click();
  await ed.getByLabel("Личные заметки").fill("Сохранить при обновлении");
  await p.waitForFunction(() => !document.body.innerText.includes("Чтение комментариев…"));
  assert.ok(cacheReads.some((request) => request.searchParams.get("kind") === "comments" && request.searchParams.get("issue") === "7"));
  await press("Свойства");
  await p
    .locator(".right")
    .getByLabel("Напомнить", { exact: true })
    .fill("2099-03-15T12:00");
  await nav("Проекты");
  await side.getByTitle("Обсерватория").click();
  await press("Люди");
  await ed.getByLabel("Связь demo-alex").selectOption("new");
  await ed.getByLabel("Связь demo-lab").selectOption({ index: 3 });
  await shot("people");
  await press("Разработка");
  await press("Управление связями · Репозитории");
  await ed.locator(".linkList").getByText("demo-lab/catalog").click();
  await press("Управление связями · Репозитории");
  await ed
    .getByRole("button", { name: "Все репозитории", exact: true })
    .click();
  await press("demo-lab/observatory");
  await press("Обновить");
  await ed.getByText("Обновить", { exact: true }).first().waitFor();
  await shot("repository");
  for (const [label, name] of [
    ["Issues", "issues"],
    ["Pull Requests", "pulls"],
    ["Ветки", "branches"],
    ["Коммиты", "commits"],
    ["CI/CD", "ci"],
  ]) {
    await press(label);
    const kind = { Issues: "issues", "Pull Requests": "pulls", "Ветки": "branches", "Коммиты": "commits", "CI/CD": "runs" }[label];
    await p.waitForFunction(() => !document.body.innerText.includes("Чтение локального кеша…"));
    assert.ok(cacheReads.some((request) => request.searchParams.get("kind") === kind && request.searchParams.get("limit") === "100"), "Expected paged cache request: " + kind);
    await shot(name);
  }
  await nav("Настройки");
  await side.getByText("Синхронизация", { exact: true }).click();
  await shot("journal");
  await side.getByText("GitHub", { exact: true }).click();
  await press("Отключить");
  await ed.getByText("Сеанс завершён, кеш сохранён").waitFor();
  await p.reload();
  await nav("Проекты");
  await side.getByTitle("Обсерватория").click();
  await press("Задачи");
  const issues = ed
    .locator(".row")
    .filter({ hasText: "Проверить сборку macOS" });
  await issues.first().waitFor();
  assert.equal(await issues.count(), 1);
  await issues.first().click();
  assert.equal(
    await ed.getByLabel("Личные заметки").inputValue(),
    "Сохранить при обновлении",
  );
  assert.equal(
    (await val()).find((x) => x.title === "Обсерватория").links.length,
    3,
  );
  assert.equal(
    (await val()).find((x) => x.id === "github:issues:42:10").alarm,
    "2099-03-15T12:00",
  );
  assert.ok(globalReads.length > 0);
  assert.ok(globalReads.every((request) => request.searchParams.get("scope") === "workspace"));
  assert.ok(globalReads.some((request) => request.searchParams.has("since")));
  assert.deepEqual(errors, []);
  console.log(
    "Projects · tree, links, GitHub mock, identity, local overrides, offline reload OK",
  );
} catch (e) {
  await shot("failure");
  console.log((await p.locator("body").innerText()).slice(-900));
  throw e;
} finally {
  await browser.close();
  proc.kill();
}
