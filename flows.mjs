import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const v = await preview({ preview: { port: 4339, strictPort: true } });
const b = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
p.setDefaultTimeout(5000);
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.log(e.message);
});
const nav = (x) => p.locator("nav").getByTitle(x, { exact: true }).click();
const side = (x) =>
  p.locator("aside:not(.right)").getByText(x, { exact: true }).click();
const press = (x) =>
  p.locator(".editor").getByText(x, { exact: true }).first().click();
const name = (x) => p.getByPlaceholder("Название", { exact: true }).fill(x);
const val = () => p.evaluate(() => JSON.parse(localStorage.items));
const tabCount = () => p.locator(".dv-tab").count();
const snap = async (n) => {
  await p.waitForTimeout(150);
  await p.screenshot({ path: "screens/" + n + ".png" });
};
mkdirSync("screens", { recursive: true });
try {
  await p.addInitScript(() => {
    if (localStorage.modules) return;
    localStorage.modules = JSON.stringify([
      "tasks",
      "notes",
      "people",
      "projects",
      "reminders",
      "calendar",
    ]);
    localStorage.removeItem("moduleVersion");
  });
  await p.goto(v.resolvedUrls.local[0]);
  await p.locator('nav [title="Документы"]').waitFor();
  assert.deepEqual(
    await p.evaluate(() => JSON.parse(localStorage.modules).slice(0, 2)),
    ["tasks", "notes"],
  );
  assert.equal(await p.locator('nav [title="Мой день"]').count(), 0);
  await nav("Заметки");
  await p.locator(".noteLine").first().click();
  const initial = await tabCount();
  await p.locator(".tab.preview").waitFor();
  await nav("Заметки");
  await p.locator(".noteLine").nth(1).click();
  assert.equal(await tabCount(), initial);
  const preview = p.locator(".tab.preview");
  const title = await preview.getAttribute("title");
  await preview.click({ button: "right" });
  await p.getByText("Закрепить", { exact: true }).click();
  const tab = p.locator(".tab").filter({ hasText: title });
  await tab.getByLabel("Открепить").click();
  await tab.getByLabel("Закрыть").click();
  await p.keyboard.press("Control+Shift+t");
  await tab.waitFor();
  await p.keyboard.press("Control+Enter");
  await p.locator("dialog input").first().fill("Проверить главу");
  await p.keyboard.press("Enter");
  await nav("Задачи");
  let count = await tabCount();
  await side("Входящие");
  await side("Сегодня");
  assert.equal(await tabCount(), count);
  const row = p.locator(".row").filter({ hasText: "Проверить главу" });
  await row.click();
  await p
    .locator(".right")
    .getByLabel("Срок", { exact: true })
    .fill("2031-06-05");
  await side("Предстоящие");
  await row.locator(".circle").click();
  await side("Завершённые");
  await row.waitFor();
  assert.equal(
    (await val()).find((x) => x.title === "Проверить главу").done,
    true,
  );
  await row.dblclick();
  await snap("task-card");
  await p.locator('header [title="Свойства"]').click();
  await p.getByTitle("Параметры записи").click();
  await p.getByRole("dialog").getByLabel("Приоритет").selectOption("Высокий");
  await p.keyboard.press("Escape");
  assert.equal(
    (await val()).find((x) => x.title === "Проверить главу").priority,
    "Высокий",
  );
  await nav("Календарь");
  assert.equal(await p.locator(".agenda .calSide").count(), 0);
  await p
    .locator(".fc-daygrid-day")
    .nth(9)
    .click({ position: { x: 12, y: 12 } });
  await name("Семинар");
  await p.locator(".right").getByLabel("Повтор").selectOption("WEEKLY");
  await snap("event-card");
  await nav("Календарь");
  await p.locator(".fc-event").filter({ hasText: "Семинар" }).first().waitFor();
  const ev = (await val()).find((x) => x.title === "Семинар");
  assert.ok(ev.allDay && ev.repeat === "WEEKLY");
  await nav("Люди");
  await side("Студент");
  await press("Контакт");
  await name("Тестовый студент");
  await p.getByLabel("Группа или организация").fill("Демо");
  await snap("student-card");
  await press("Создать задачу");
  await p.locator("dialog input").first().fill("Проверить отчёт");
  await p.keyboard.press("Enter");
  assert.equal(
    (await val()).find((x) => x.title === "Проверить отчёт").person,
    (await val()).find((x) => x.title === "Тестовый студент").id,
  );
  await nav("Документы");
  await p.locator(".editor input[type=file]").setInputFiles({
    name: "test.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Демо документа"),
  });
  await p.locator("pre").getByText("Демо документа").waitFor();
  const project = (await val()).find((x) => x.type === "projects");
  await p
    .locator(".right")
    .getByLabel("Проект", { exact: true })
    .selectOption(project.id);
  await snap("document-preview");
  await nav("Проекты");
  await p.locator(".projects button").first().click();
  await press("Документы");
  await p.locator(".row").filter({ hasText: "test.txt" }).waitFor();
  await snap("project-documents");
  await nav("Заметки");
  await press("Новая заметка");
  await name("Доклад");
  await p.locator(".tiptap").fill("Черновик доклада");
  await p
    .locator(".right")
    .getByLabel("Проект", { exact: true })
    .selectOption(project.id);
  await press("Markdown");
  assert.match(
    await p.getByLabel("Markdown", { exact: true }).inputValue(),
    /Черновик/,
  );
  await press("Визуальный");
  await snap("note-editor");
  await nav("Идеи");
  await press("Идея");
  await name("Замысел");
  await snap("idea-card");
  await press("Создать задачу");
  await p
    .getByRole("dialog")
    .getByText("Создать задачу", { exact: true })
    .click();
  await p.waitForTimeout(120);
  const data = await val(),
    idea = data.find((x) => x.type === "ideas" && x.title === "Замысел");
  assert.ok(data.some((x) => x.type === "tasks" && x.link === idea.id));
  await nav("Напоминания");
  await press("Добавить");
  await name("Проверить работу");
  await snap("reminder-card");
  await nav("Задачи");
  await p
    .locator(".row")
    .filter({ hasText: "Проверить главу" })
    .click({ button: "right" });
  await p.getByText("Открыть справа", { exact: true }).click();
  await p.waitForTimeout(300);
  assert.equal(await p.locator(".dv-groupview").count(), 2);
  await p.setViewportSize({ width: 1280, height: 720 });
  await snap("narrow-split");
  await p.reload();
  await p.locator(".dv-groupview").nth(1).waitFor();
  assert.equal(await p.locator(".dv-groupview").count(), 2);
  assert.ok(
    (await val()).some((x) => x.title === "Доклад" && x.project === project.id),
  );
  assert.deepEqual(errors, []);
  console.log("Workspace scenarios passed");
} catch (e) {
  await snap("debug");
  throw e;
} finally {
  await b.close();
  v.httpServer.close();
}
