import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const tmp = mkdtempSync(join(tmpdir(), "studio-"));
const proc = spawn(
  "python3",
  [
    "-c",
    "import sys,backend,uvicorn;backend.database=sys.argv[1];uvicorn.run(backend.app,host='127.0.0.1',port=4382,log_level='warning')",
    join(tmp, "test.sqlite"),
  ],
  { stdio: "inherit" },
);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const url = "http://127.0.0.1:4382";
try {
  const p = await browser.newPage();
  const errors = [];
  const workspacePatches = [];
  p.on("request", (req) => {
    if (req.method() === "PATCH" && req.url().includes("/api/workspace?"))
      workspacePatches.push(req.postDataJSON());
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => {
    console.log(d.message());
    d.accept();
  });
  p.setDefaultTimeout(5000);
  for (let i = 0; i < 50; i++) {
    if (proc.exitCode !== null) throw Error("Server failed");
    if (await fetch(url).catch(() => null)) break;
    await p.waitForTimeout(100);
  }
  await p.goto(url);
  const sync = async () => {
    await p.waitForTimeout(450);
    await p
      .locator("footer")
      .getByText("SQLite", { exact: false })
      .or(p.locator("footer").filter({ hasText: "SQLite" }))
      .first()
      .waitFor();
  };
  await sync();
  const revisionBefore = (await (await fetch(url + "/api/workspace")).json())
    .revision;
  await p.getByText("Новая задача").click();
  await p.locator("dialog input").first().fill("Отменённая задача");
  await p.keyboard.press("Escape");
  await sync();
  assert.equal(
    (await (await fetch(url + "/api/workspace")).json()).revision,
    revisionBefore,
  );
  await p.getByText("Новая задача").click();
  await p.getByPlaceholder("Название").fill("Личная запись");
  await p.getByLabel("Напомнить", { exact: true }).fill("2020-01-01T10:00");
  await p.getByText("Создать задачу", { exact: true }).click();
  assert.equal(await p.locator(".bottom").count(), 0);
  await p.keyboard.press("Control+j");
  await p.locator(".bottom").waitFor();
  await sync();
  const created = workspacePatches.find((change) =>
    change.upserts.some((record) => record.title === "Личная запись"),
  );
  assert.ok(created, "Creating a task must use PATCH");
  assert.equal(created.upserts.length, 1, "Do not resend unrelated records");
  assert.deepEqual(created.deletes, []);
  await p.reload();
  await p
    .locator(".bottom")
    .getByText(/Напоминание • Личная запись/)
    .waitFor();
  assert.equal(
    await p
      .locator(".bottom")
      .getByText(/Напоминание • Личная запись/)
      .count(),
    1,
  );
  await p.locator("nav").getByTitle("Настройки").click();
  await p.locator("aside").getByText("Резервное копирование").click();
  await p.getByText("Сохранить копию на сервере").click();
  await p.waitForTimeout(200);
  await p.getByText("Удалить демонстрационные записи").click();
  await sync();
  const read = async () => await (await fetch(url + "/api/workspace")).json();
  const state = await read();
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].title, "Личная запись");
  assert.equal(state.demo, false, "Removing demo records must persist the matching demo flag");
  assert.equal(await p.evaluate(() => localStorage.getItem("pending")), null);
  assert.ok(workspacePatches.some((change) => !change.demo && change.deletes.length > 0));
  await p.getByText("Восстановить последнюю копию").click();
  await p.waitForTimeout(850);
  await sync();
  assert.ok((await read()).items.length > 1);
  assert.equal((await read()).demo, true, "Restoring the backup restores the demo flag");
  await p.locator("nav").getByTitle("Календарь").click();
  await p.getByTitle("Действия календаря").click();
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    p.getByTitle("Экспорт ICS").click(),
  ]);
  await p.locator(".calMain input[type=file]").setInputFiles(await file.path());
  await sync();
  assert.equal(
    (await read()).items.filter((x) => x.type === "calendar").length,
    6,
  );
  const handle = p.locator("aside .handle").first(),
    pos = await handle.boundingBox();
  await p.mouse.move(pos.x + 2, pos.y + 20);
  await p.mouse.down();
  await p.mouse.move(pos.x + 55, pos.y + 20);
  await p.mouse.up();
  assert.ok((await p.locator("aside").first().boundingBox()).width > 270);
  await p.locator("nav").getByTitle("Задачи").click();
  await p.getByText("Kanban", { exact: true }).click();
  const tile = p.locator(".board .tile").filter({ hasText: "Личная запись" });
  await tile.dragTo(p.locator(".board section").nth(1), {
    targetPosition: { x: 52, y: 64 },
  });
  await sync();
  assert.equal(
    (await read()).items.find((r) => r.title === "Личная запись").status,
    "В работе",
  );
  const other = await browser.newPage({ timezoneId: "Asia/Tokyo" });
  await other.goto(url);
  await other.locator("nav").getByTitle("Задачи").click();
  await other
    .getByText("Личная запись", { exact: true })
    .first()
    .waitFor({ timeout: 4000 });
  assert.equal(await other.locator(".bottom").count(), 0);
  await other.close();
  console.log("Kanban / timezone reload OK");
  const nav = (title) =>
    p.locator("nav").getByTitle(title, { exact: true }).click();
  await nav("Почта");
  await p.getByLabel("Импорт EML").setInputFiles({
    name: "demo.eml",
    mimeType: "message/rfc822",
    buffer: Buffer.from(
      "From: demo@example.invalid\r\nSubject: Demo report\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nТестовое письмо без внешних ресурсов",
    ),
  });
  await p.locator(".reading button").filter({ hasText: "Demo report" }).click();
  await p
    .locator(".message pre")
    .getByText("Тестовое письмо без внешних ресурсов")
    .waitFor();
  await p.screenshot({ path: "screens/mail-reading.png" });
  await p.locator(".message").getByText("Создать задачу").click();
  await p
    .locator("dialog")
    .getByText("Создать задачу", { exact: true })
    .click();
  await sync();
  const records = (await read()).items;
  const email = records.find((r) => r.type === "mail");
  assert.equal(email.meta.read, "1");
  assert.ok(records.some((r) => r.type === "tasks" && r.link === email.id));
  await nav("Репозитории");
  await p.getByText("Локальные снимки JSON", { exact: true }).click();
  await p.getByLabel("Репозиторий", { exact: true }).fill("demo/studio");
  const json = {
    name: "issues.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify([
        {
          number: 17,
          title: "Демо · Проверка сроков",
          user: { login: "demo" },
          state: "open",
          body: "Проверить срок",
        },
      ]),
    ),
  };
  await p.getByLabel("Импорт JSON").setInputFiles(json);
  await p.locator(".row").filter({ hasText: "Проверка сроков" }).click();
  await p.locator(".record").getByText("Создать задачу").click();
  await p
    .locator("dialog")
    .getByText("Создать задачу", { exact: true })
    .click();
  await sync();
  const next = (await read()).items;
  assert.ok(
    next.some(
      (r) =>
        r.type === "tasks" &&
        r.link === next.find((x) => x.type === "repos").id,
    ),
  );
  await p.screenshot({ path: "screens/repo-issue.png" });
  console.log("EML and JSON imports OK");
  assert.deepEqual(errors, []);
  console.log("SQLite / backup / ICS / reminders / resize OK");
} finally {
  proc.kill();
  await browser.close();
}
