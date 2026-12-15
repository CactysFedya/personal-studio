import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({ preview: { port: 4346, strictPort: true } });
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const p = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  timezoneId: "Europe/Berlin",
});
p.setDefaultTimeout(5000);
try {
  await p.goto(server.resolvedUrls.local[0]);
  await p.locator("nav").getByTitle("Календарь").click();
  await p.locator(".calMain").getByText("День", { exact: true }).click();
  const event = p
    .locator(".fc-timegrid-event")
    .filter({ hasText: "Планирование спринта" })
    .first();
  await event.waitFor();
  const read = async () =>
    p.evaluate(() =>
      JSON.parse(localStorage.items).find(
        (r) => r.title === "Планирование спринта",
      ),
    );
  async function drag(el, dy) {
    const box = await el.boundingBox(),
      x = box.x + box.width * 0.5,
      y = box.y + box.height * 0.5;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x, y + dy, { steps: 16 });
    await p.mouse.up();
    await p.waitForTimeout(450);
  }
  const height = (
    await p.locator(".fc-timegrid-slot-lane").first().boundingBox()
  ).height;
  await drag(event, height);
  assert.equal((await read()).time, "10:30");
  await event.hover();
  await drag(event.locator(".fc-event-resizer-end"), height);
  assert.equal((await read()).body, "11:45");
  await p.locator(".calSide").getByLabel("Рабочий").uncheck();
  await event.waitFor({ state: "hidden" });
  await p.reload();
  assert.equal((await read()).body, "11:45");
  console.log("Calendar drag, resize, visibility and local time OK");
} catch (e) {
  await p.screenshot({ path: "/tmp/dragcal.png" });
  throw e;
} finally {
  await browser.close();
  server.httpServer.close();
}
