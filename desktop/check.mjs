// 위젯이 진짜로 뜨고, 접히고, 붙고, 되돌아오는지 확인한다. 먼저 저장소 맨 위에서 npm run build:preview를 실행한다.
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron } from "playwright-core";

const here = import.meta.dirname, PORT = Number(process.env.PORT ?? 5177);
const page = readFileSync(join(here, "../dist-preview/index.html"));
const server = createServer((_q, r) => r.setHeader("content-type", "text/html").end(page)).listen(PORT);
const data = mkdtempSync(join(tmpdir(), "widget-"));
let failed = false;
const ok = (name, pass, seen) => { console.log(pass ? "PASS" : "FAIL", name, pass ? "" : JSON.stringify(seen)); failed ||= !pass; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const open = async () => {
  const app = await _electron.launch({
    args: [here, `--user-data-dir=${data}`, ...(process.platform === "linux" ? ["--no-sandbox"] : [])],
    env: { ...process.env, WIDGET_URL: `http://localhost:${PORT}/` },
  });
  // 진짜 마우스 대신 정해 준 자리를 쓴다
  await app.evaluate(({ screen }) => { global.cursor = { x: -5000, y: -5000 }; screen.getCursorScreenPoint = () => global.cursor; });
  const w = await app.firstWindow();
  w.setDefaultTimeout(15_000);
  w.on("pageerror", (e) => ok("page error", false, e.message));
  await w.locator(".mini, .bookmark").waitFor();
  await wait(1000);
  const bounds = () => app.evaluate(({ BrowserWindow, screen }) => {
    const win = BrowserWindow.getAllWindows()[0], b = win.getBounds();
    return { ...b, area: screen.getDisplayMatching(b).workArea, top: win.isAlwaysOnTop() };
  });
  return { app, w, bounds };
};
const drag = async (w, target, dx, dy) => {
  const b = await target.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  // 창이 움직이면 창 안의 좌표도 달라지므로 화면 좌표를 정해서 보낸다
  await target.evaluate((el, [x, y, dx, dy]) => {
    el.setPointerCapture = () => {};
    const send = (type, i) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, screenX: x + dx * i, screenY: y + dy * i }));
    send("pointerdown", 0); for (const i of [0.25, 0.5, 0.75, 1]) send("pointermove", i); send("pointerup", 1);
  }, [x, y, dx, dy]);
  await wait(500);
};

let { app, w, bounds } = await open();
const first = await bounds();
ok("opens on top, on screen", first.top && first.width === 384 && first.height === 520 && first.x + first.width <= first.area.x + first.area.width, first);
await w.getByRole("button", { name: "오늘에 할 일 적기" }).click();
await w.keyboard.type("widget test");
await w.keyboard.press("Enter");
await w.keyboard.type("second");
await w.keyboard.press("Enter");
await w.keyboard.press("Escape");
await w.getByRole("checkbox", { name: "widget test" }).click();
await wait(900);
ok("adds and checks", (await w.locator(".minihead span").innerText()) === "1 / 2", await w.locator(".minihead").innerText());
await w.screenshot({ path: join(here, "check-open.png") });

await drag(w, w.locator(".grip-size"), 60, 40);
const big = await bounds();
ok("resizes by the grip", big.width === 444 && big.height === 560, big);

await w.getByRole("button", { name: "접어 두기" }).click();
await wait(800);
const small = await bounds();
ok("tucks to the right edge", small.x + small.width === small.area.x + small.area.width && small.height === 72 && small.width < 240, small);
ok("bookmark text", (await w.locator(".bookmark").innerText()).replace(/\s+/g, " ") === "오늘 +1", await w.locator(".bookmark").innerText());
await w.screenshot({ path: join(here, "check-folded.png") });
await drag(w, w.locator(".bookmark"), -30, 120);
const slid = await bounds();
ok("bookmark slides along the edge", slid.y === small.y + 120 && slid.x === small.x && (await w.locator(".bookmark").count()) === 1, slid);
await app.close();

({ app, w, bounds } = await open());
const again = await bounds();
ok("stays tucked after restart", (await w.locator(".bookmark").count()) === 1 && again.x + again.width === again.area.x + again.area.width && again.y === slid.y, again);
await w.locator(".bookmark").click();
await wait(800);
const back = await bounds();
ok("unfolds to the old place", back.width === 444 && back.height === 560 && back.y === big.y, back);
ok("keeps todos", (await w.locator(".minihead span").innerText()) === "1 / 2");

let near = null;
const put = async (x) => { // 끌어다 놓은 것과 같은 일을 한다
  await app.evaluate(({ BrowserWindow }, x) => { const win = BrowserWindow.getAllWindows()[0]; win.setPosition(x, win.getPosition()[1]); }, x);
  await app.evaluate(({ BrowserWindow }) => { const win = BrowserWindow.getAllWindows()[0]; win.emit("will-move", {}, win.getBounds()); });
  await wait(200);
  near = await w.locator(".mini").getAttribute("data-near");
  if (near) await w.screenshot({ path: join(here, "check-near.png") });
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].emit("moved"); });
  await wait(600);
  return bounds();
};
const { area } = back, rightEdge = area.x + area.width;
ok("snaps to the left", (await put(area.x + 25)).x === area.x - 12, await bounds());
ok("shows the pull, then docks", near === "left" && (await w.locator(".mini").getAttribute("data-dock")) === "left" && (await w.locator(".magnet").count()) === 0, near);
await w.screenshot({ path: join(here, "check-docked.png") });
ok("stays free in the middle", (await put(area.x + 200)).x === area.x + 200, await bounds());
ok("no pull in the middle", near === null && (await w.locator(".mini").getAttribute("data-dock")) === null, near);
ok("snaps from 100px away", (await put(rightEdge - 444 - 90)).x === rightEdge - 444 + 12, await bounds());
ok("snaps to the right", (await put(rightEdge - 444 - 25)).x === rightEdge - 444 + 12, await bounds());
await w.getByRole("button", { name: "접어 두기" }).click();
await wait(800);
await drag(w, w.locator(".bookmark"), -(area.width - 60), 30);
const crossed = await bounds();
ok("bookmark crosses to the left edge", crossed.x === area.x && (await w.locator(".bookmark").getAttribute("data-side")) === "left", crossed);
await w.locator(".bookmark").click();
await wait(800);
ok("unfolds on the new side", (await bounds()).x === area.x - 12 && (await bounds()).width === 444, await bounds());

const mouse = async (x, y) => { await app.evaluate((_e, c) => { global.cursor = c; }, { x: Math.round(x), y: Math.round(y) }); await wait(900); };
const folded = async () => (await w.locator(".bookmark").count()) === 1;
const away = [area.x + area.width / 2 + 300, area.y + area.height - 4];
await w.getByRole("button", { name: "접어 두기" }).click();
await wait(500);
const tuck = await bounds();
await app.evaluate((_e, c) => { global.cursor = c; }, { x: tuck.x + 30, y: tuck.y + 30 });
await mouse(...away);
ok("still tucked", await folded());
await mouse(tuck.x + 30, tuck.y + 30);
const peeked = await bounds();
ok("hover opens at the same edge", !(await folded()) && peeked.width === 444 && peeked.x === area.x - 12 && peeked.y <= tuck.y, peeked);
await w.screenshot({ path: join(here, "check-peek.png") });
await mouse(peeked.x + 200, peeked.y + 300);
ok("stays open inside", !(await folded()));
await mouse(...away);
const closed = await bounds();
ok("leaving closes it", (await folded()) && closed.x === area.x && closed.y === tuck.y, closed);
await mouse(tuck.x + 30, tuck.y + 30);
await w.getByRole("button", { name: "오늘에 할 일 적기" }).click();
await w.keyboard.type("draft");
await w.evaluate(() => { document.hasFocus = () => true; });
await mouse(...away);
ok("stays open while writing", !(await folded()) && (await w.locator(".minicard textarea").inputValue()) === "draft");
await w.evaluate(() => { document.hasFocus = () => false; });
await wait(600);
ok("closes after going to another window", await folded());
await mouse(tuck.x + 30, tuck.y + 30);
await w.getByRole("button", { name: "펼쳐 두기" }).click();
await mouse(...away);
ok("pinned stays open", !(await folded()));
const at = await bounds();
await mouse(at.x + 30, at.y + 30);
await w.getByRole("button", { name: "접어 두기" }).click();
await wait(900);
ok("tucking under the mouse does not reopen", await folded());
await mouse(...away);
await mouse(tuck.x + 30, at.y + 30);
await app.evaluate((_e, c) => { global.cursor = c; }, { x: area.x + 240, y: Math.round(at.y) + 30 }); // 끄는 동안 마우스도 함께 간다
await put(area.x + 200);
await mouse(...away);
ok("dragged out of the edge stays open", !(await folded()) && (await bounds()).x === area.x + 200, await bounds());
await app.close();
server.close();
process.exit(failed ? 1 : 0);
