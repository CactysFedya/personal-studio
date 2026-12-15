import { chromium } from "playwright";
import { preview } from "vite";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const v = await preview({ preview: { port: 4343 } }),
  b = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
const p = await b.newPage(),
  errors = [];
p.setDefaultTimeout(4500);
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
const path = "screens";
mkdirSync(path, { recursive: true });
const shot = async (n) => {
  await p.waitForTimeout(170);
  await p.screenshot({ path: path + "/" + n + ".png" });
  const overflow = await p.evaluate(() =>
    Array.from(
      document.querySelectorAll("body,.shell,main,.editor,.content,.agenda"),
    )
      .filter((x) => x.scrollWidth > x.clientWidth + 1)
      .map((x) => x.className),
  );
  if (n.endsWith("-home"))
    assert.ok(
      await p
        .locator(".editor[data-view=home]")
        .evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
    );
  if (overflow.length) errors.push(n + overflow.join(","));
};
try {
  await p.goto(v.resolvedUrls.local[0]);
  await p.getByText("Новая задача").waitFor();
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1920, 1080],
    [2560, 1440],
  ]) {
    await p.setViewportSize({ width, height });
    for (const theme of ["light", "dark", "graphite"]) {
      await p.locator("nav").getByTitle("Настройки").click();
      await p
        .locator("aside")
        .getByText("Цветовые темы", { exact: true })
        .click();
      await p.locator(".editor select").first().selectOption(theme);
      await p.locator(".shell[data-theme=" + theme + "]").waitFor();
      for (const [i, name] of [
        "home",
        "tasks",
        "calendar",
        "projects",
        "notes",
        "contacts",
        "reminders",
        "ideas",
        "documents",
        "mail",
        "repos",
      ].entries()) {
        await p
          .locator("nav")
          .getByTitle(
            [
              "Мой день",
              "Задачи",
              "Календарь",
              "Проекты",
              "Заметки",
              "Люди",
              "Напоминания",
              "Идеи",
              "Документы",
              "Почта",
              "Репозитории",
            ][i],
            { exact: true },
          )
          .click();
        await shot(theme + "-" + width + "-" + name);
        if (width === 1440 && i === 1) {
          for (const x of ["Таблица", "Kanban", "Список"]) {
            await p.getByText(x, { exact: true }).first().click();
            await shot(theme + "-tasks-" + x);
          }
        }
        if (width === 1440 && i === 2) {
          for (const x of ["Неделя", "День", "Год", "Список", "Месяц"]) {
            await p.getByText(x, { exact: true }).first().click();
            await shot(theme + "-calendar-" + x);
          }
        }
      }
      await p.locator("nav").getByTitle("Настройки").click();
      await shot(theme + "-" + width + "-settings");
    }
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.locator(".editor select").first().selectOption("light");
  await p.getByText("UI Kit", { exact: true }).first().click();
  await shot("kit");
  await p.getByTitle("Помощник · без модели").click();
  await shot("assistant");
  await p.getByTitle("Помощник · без модели").click();
  await p.getByTitle("Мой день").first().click();
  await p.locator(".day").getByText("Новая задача").click();
  await p.getByPlaceholder("Название").fill("Пример разделения редактора");
  await shot("compact-task");
  await p.getByText("Создать и открыть").click();
  await shot("inspector");
  await p.locator("header [title=Свойства]").click();
  await shot("without-inspector");
  await p.getByTitle("Разделить редактор").first().click();
  await shot("split");
  await p.keyboard.press("Control+j");
  await shot("notifications");
  assert.deepEqual(errors, []);
} finally {
  await b.close();
  v.httpServer.close();
}
