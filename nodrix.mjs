import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync("screens", { recursive: true });
const v = await preview({ preview: { port: 4351, strictPort: true } }),
  browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.setDefaultTimeout(7500);
p.on("pageerror", (e) => errors.push(e.message));
const nav = (name) => p.locator("nav").getByTitle(name, { exact: true });
const state = () => p.evaluate(() => localStorage.items);
const shot = async (n) => {
  await p.waitForTimeout(220);
  await p.screenshot({ path: "screens/" + n + ".png" });
};
const css = (el, key) => el.evaluate((x, k) => getComputedStyle(x)[k], key);
try {
  await p.goto(v.resolvedUrls.local[0]);
  await p.locator(".day").waitFor();
  assert.equal(await p.locator("aside,.bottom").count(), 0);
  assert.equal(await p.locator(".dv-tab").count(), 1);
  const initial = await state();
  await p.keyboard.press("Control+Enter");
  await p.locator("dialog input").first().fill("  ");
  await p.keyboard.press("Enter");
  await p.locator("dialog").waitFor();
  await p.keyboard.press("Escape");
  await p.locator("dialog").waitFor({ state: "detached" });
  assert.equal(await state(), initial);
  await p.getByTitle("Настроить разделы").click();
  await p.locator('.editor input[aria-label="Почта"]').uncheck();
  await nav("Мой день").click();
  assert.equal(await p.locator(".overview").getByText("Почта").count(), 0);
  await nav("Настройки").click();
  await p.locator('.editor input[aria-label="Почта"]').check();
  for (const theme of ["light", "dark", "graphite"]) {
    await nav("Настройки").click();
    await p
      .locator("aside")
      .getByText("Цветовые темы", { exact: true })
      .click();
    await p.locator(".editor select").first().selectOption(theme);
    await nav("Задачи").click();
    const selected = nav("Задачи"),
      other = nav("Календарь");
    await other.hover();
    assert.notEqual(
      await css(selected, "backgroundColor"),
      await css(other, "backgroundColor"),
    );
    await p.keyboard.press("Tab");
    assert.equal(
      await p.evaluate(() => document.activeElement.matches(":focus-visible")),
      true,
    );
    await shot(theme + "-focus");
    await p.locator(".dv-active-tab .tab").click({ button: "right" });
    await p.getByText("Закрыть все", { exact: true }).click();
    await p.locator(".welcome").waitFor();
    assert.equal(await p.locator("aside").count(), 0);
    assert.equal(await p.getByText("Без названия").count(), 0);
    if (theme === "light")
      assert.equal(
        await css(p.locator(".welcome"), "backgroundColor"),
        "rgb(243, 246, 250)",
      );
    await shot(theme + "-welcome");
    await p.reload();
    await p.locator(".welcome").waitFor();
    await p.locator(".welcome").getByText("Мой день").click();
  }
  await p.keyboard.press("Control+Enter");
  await p.locator("dialog input").first().fill("Рабочий блок");
  await p.getByText("Создать и открыть").click();
  await p.getByText("Запланировать интервал").click();
  await p.locator(".right").getByLabel("Окончание").fill("11:30");
  const records = JSON.parse(await state()),
    task = records.find(
      (r) => r.type === "tasks" && r.title === "Рабочий блок",
    );
  assert.ok(
    records.some(
      (r) => r.type === "calendar" && r.link === task.id && r.body === "11:30",
    ),
  );
  await nav("Календарь").click();
  await p.locator(".calMain").getByText("День", { exact: true }).click();
  await p
    .locator(".fc-event")
    .filter({ hasText: "Интервал" })
    .first()
    .waitFor();
  await shot("work-block");
  await nav("Настройки").click();
  await p.locator("aside").getByText("ИИ", { exact: true }).click();
  await p.getByPlaceholder("Имя модели Ollama").fill("local-mock");
  const requests = [];
  await p.route("http://127.0.0.1:11434/**", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      json: { message: { content: "Ответ тестового адаптера" } },
    });
  });
  await nav("Помощник · Ollama").click();
  await p.getByPlaceholder("Задать вопрос").fill("План");
  p.once("dialog", (dialog) => dialog.dismiss());
  await p.getByText("Спросить", { exact: true }).click();
  assert.equal(requests.length, 0);
  p.once("dialog", (dialog) => dialog.accept());
  await p.getByText("Спросить", { exact: true }).click();
  await p.getByText("Ответ тестового адаптера").waitFor();
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].messages, [{ role: "user", content: "План" }]);
  await p.getByTitle("В отдельную вкладку").click();
  await p.locator(".editor").getByText("Ответ тестового адаптера").waitFor();
  console.log("Ollama mock consent and session OK");
  assert.deepEqual(errors, []);
  console.log(
    "Nodrix welcome, draft, preferences, themes, focus and work blocks OK",
  );
} catch (e) {
  await shot("failure");
  console.log(errors);
  throw e;
} finally {
  await browser.close();
  v.httpServer.close();
}
