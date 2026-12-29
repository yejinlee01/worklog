const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, screen, session, shell } = require("electron");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

/* 배포된 작업일지의 작은 창을 바탕화면에 띄우는 껍데기. 화면은 모두 웹앱(src/Mini.tsx)에 있어서 웹앱을 고치면 함께 바뀐다. */
const HOME = "https://yejinlee01.github.io/worklog/";
const URL_ = (!app.isPackaged && process.env.WIDGET_URL) || HOME; // 개발할 때만 다른 주소를 쓸 수 있다
const SCHEME = "worklog-widget";
const MIN = { width: 280, height: 240 }, BOOKMARK = 72;
const LOGIN_MS = 10 * 60e3;

let win, tray, start;
let pending = null; // 브라우저에서 돌아올 로그인을 알아보는 표

const file = () => path.join(app.getPath("userData"), "window.json");
/** open: 펼친 자리와 크기, side·y: 접었을 때 붙는 쪽과 높이 */
let place = { open: null, folded: false, side: "right", y: 0, top: true };
const load = () => { try { place = { ...place, ...JSON.parse(fs.readFileSync(file(), "utf8")) }; } catch { /* 처음 켰다 */ } };
const save = () => { try { fs.writeFileSync(file(), JSON.stringify(place)); } catch { /* 다음에 처음 자리에서 열린다 */ } };

const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), Math.max(lo, hi));
/** 모니터를 바꾸거나 빼도 화면 밖에 남지 않게 한다. */
const inside = (b) => {
  const a = screen.getDisplayMatching(b).workArea;
  const width = Math.min(b.width, a.width), height = Math.min(b.height, a.height);
  return { width, height, x: clamp(b.x, a.x, a.x + a.width - width), y: clamp(b.y, a.y, a.y + a.height - height) };
};
const firstPlace = () => {
  const a = screen.getPrimaryDisplay().workArea;
  return { width: 384, height: 520, x: a.x + a.width - 384 - 24, y: a.y + 48 };
};
const setBounds = (b) => win.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) });

const fold = (width) => {
  const a = screen.getDisplayMatching(place.open).workArea;
  if (!place.folded) {
    place.side = place.open.x + place.open.width / 2 < a.x + a.width / 2 ? "left" : "right";
    place.y = place.open.y;
    place.folded = true;
  }
  const w = clamp(width, 80, 320);
  place.y = clamp(place.y, a.y, a.y + a.height - BOOKMARK);
  setBounds({ width: w, height: BOOKMARK, x: place.side === "left" ? a.x : a.x + a.width - w, y: place.y });
  save();
  return place.side;
};
const unfold = () => {
  place.folded = false;
  place.open = inside(place.open);
  setBounds(place.open);
  save();
};

const drag = (kind, dx, dy, first) => {
  if (first) start = win.getBounds(); // 처음 크기에서 늘 다시 계산해 화면 배율 때문에 조금씩 커지지 않게 한다
  if (!start) return;
  const a = screen.getDisplayMatching(start).workArea;
  if (kind === "slide" && place.folded) {
    place.y = clamp(start.y + dy, a.y, a.y + a.height - BOOKMARK);
    setBounds({ ...start, y: place.y });
  } else if (kind === "size" && !place.folded) {
    place.open = { ...start, width: clamp(start.width + dx, MIN.width, a.width), height: clamp(start.height + dy, MIN.height, a.height) };
    setBounds(place.open);
  }
  save();
};

const login = () => {
  pending = { state: randomBytes(16).toString("hex"), until: Date.now() + LOGIN_MS };
  void shell.openExternal(`${URL_}#widget-${pending.state}`);
};
/** 내가 방금 연 로그인에서 돌아온 것만 받는다. */
const receive = (args) => {
  const link = args.find((a) => a.startsWith(`${SCHEME}://`));
  if (!link) return;
  const q = new URL(link).searchParams, token = q.get("token");
  if (!pending || Date.now() > pending.until || q.get("state") !== pending.state || !token) return;
  pending = null;
  win.webContents.send("token", token);
};

const show = () => { win.show(); win.focus(); };
const menu = () => Menu.buildFromTemplate([
  { label: win.isVisible() ? "위젯 숨기기" : "위젯 보이기", click: () => (win.isVisible() ? win.hide() : show()) },
  { label: "작업일지 열기", click: () => void shell.openExternal(HOME) },
  { type: "separator" },
  { label: "늘 다른 창 위에 두기", type: "checkbox", checked: place.top, click: (i) => { place.top = i.checked; win.setAlwaysOnTop(place.top); save(); } },
  { label: "PC를 켤 때 자동으로 띄우기", type: "checkbox", checked: app.getLoginItemSettings().openAtLogin, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }) },
  { type: "separator" },
  { label: "로그아웃", click: () => win.webContents.send("logout") },
  { label: "끝내기", click: () => app.quit() },
]);

const create = () => {
  load();
  place.open = inside(place.open ?? firstPlace());
  win = new BrowserWindow({
    ...place.open, show: false, frame: false, transparent: true, resizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: place.top, title: app.getName(), icon: path.join(__dirname, "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.once("ready-to-show", () => win.show());
  win.on("move", () => { if (!place.folded) place.open = { ...place.open, ...(([x, y]) => ({ x, y }))(win.getPosition()) }; });
  win.on("moved", save);
  // 작업일지 말고 다른 주소는 위젯 안에서 열지 않는다
  win.webContents.on("will-navigate", (e, to) => { if (!to.startsWith(URL_)) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith("https://")) void shell.openExternal(url); return { action: "deny" }; });
  // 인터넷 없이 켜졌으면 연결될 때까지 다시 연다
  win.webContents.on("did-fail-load", (_e, code, _d, _u, main) => { if (main && code !== -3) setTimeout(() => void win.loadURL(URL_).catch(() => {}), 10_000); });
  void win.loadURL(URL_).catch(() => {});
};

const from = (fn) => (e, ...args) => { if (e.senderFrame?.url.startsWith(URL_)) return fn(...args); };

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.setAsDefaultProtocolClient(SCHEME, ...(app.isPackaged ? [] : [process.execPath, [path.resolve(__dirname)]]));
  app.on("second-instance", (_e, argv) => { receive(argv); show(); });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_c, _p, answer) => answer(false));
    ipcMain.handle("state", from(() => ({ folded: place.folded, side: place.side })));
    ipcMain.handle("fold", from((width) => fold(Number(width) || 200)));
    ipcMain.handle("unfold", from(unfold));
    ipcMain.on("drag", from((kind, dx, dy, first) => drag(kind, Number(dx) || 0, Number(dy) || 0, !!first)));
    ipcMain.on("login", from(login));
    create();
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, "icon.png")).resize({ width: 32, height: 32 }));
    tray.setToolTip(app.getName());
    tray.on("click", show);
    tray.on("right-click", () => tray.popUpContextMenu(menu()));
    screen.on("display-metrics-changed", () => { if (place.folded) fold(win.getBounds().width); else unfold(); });
    screen.on("display-removed", () => { if (place.folded) fold(win.getBounds().width); else unfold(); });
  });
}
