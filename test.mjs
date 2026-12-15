import { chromium } from "playwright";
import assert from "node:assert/strict";
import { preview } from "vite";
const server = await preview({ preview: { port: 4299, strictPort: true } });
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 840 } });
  p.setDefaultTimeout(3500);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e);
    console.log(e.message);
  });
  await p.goto("http://localhost:4299");
  await p.waitForTimeout(500);
  await p.screenshot({ path: "preview.png" });
  await p.getByText("Новая задача").click();
  await p.getByPlaceholder("Название").fill("Контрольная задача");
  await p.getByText("Создать и открыть").click();
  await p.waitForTimeout(300);
  await p.reload();

  assert.equal(
    await p.getByPlaceholder("Название").inputValue(),
    "Контрольная задача",
  );
  await p.keyboard.press("Control+k");
  await p.locator(".palette input").fill("Контрольная");
  await p.keyboard.press("Enter");
  await p.getByTitle("Сменить тему").click();
  await p.getByTitle("Разделить редактор").first().click();
  await p.waitForTimeout(200);
  assert.equal(await p.locator(".dv-groupview").count(), 2);
  await p.reload();
  await p.locator(".shell:not(.light)").waitFor();
  assert.equal(await p.locator(".dv-groupview").count(), 2);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
