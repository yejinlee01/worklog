// 위젯이 진짜로 뜨고, 접히고, 붙고, 되돌아오는지 확인한다. 먼저 저장소 맨 위에서 npm run build:preview를 실행한다.
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron } from "playwright-core";

const here = import.meta.dirname;
const page = readFileSync(join(here, "../dist-preview/index.html"));
const server = createServer((_q, r) => r.setHeader("content-type", "text/html").end(page)).listen(5177);
const data = mkdtempSync(join(tmpdir(), "widget-"));
let failed = false;
const ok = (name, pass, seen) => { console.log(pass ? "PASS" : "FAIL", name, pass ? "" : JSON.stringify(seen)); failed ||= !pass; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const open = async () => {
  const app = await _electron.launch({
    args: [here, `--user-data-dir=${data}`, ...(process.platform === "linux" ? ["--no-sandbox"] : [])],
    env: { ...process.env, WIDGET_URL: "http://localhost:5177/" },
  });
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
await app.close();
server.close();
process.exit(failed ? 1 : 0);
