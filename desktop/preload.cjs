const { contextBridge, ipcRenderer } = require("electron");

/** 웹앱이 쓸 수 있는 것은 이것뿐이다. 모양은 src/desk.ts와 같다. */
contextBridge.exposeInMainWorld("worklogDesk", {
  version: process.argv.find((a) => a.startsWith("--widget-version="))?.split("=")[1],
  state: () => ipcRenderer.invoke("state"),
  fold: (width) => ipcRenderer.invoke("fold", width),
  unfold: () => ipcRenderer.invoke("unfold"),
  drag: (kind, dx, dy, first) => ipcRenderer.send("drag", kind, dx, dy, first),
  onSide: (cb) => { ipcRenderer.on("side", (_e, side) => cb(side)); },
  onHover: (cb) => { ipcRenderer.on("hover", (_e, what) => cb(what)); },
  peek: () => ipcRenderer.send("peek"),
  onDock: (cb) => { ipcRenderer.on("dock", (_e, dock) => cb(dock)); },
  login: () => ipcRenderer.send("login"),
  onToken: (cb) => { ipcRenderer.on("token", (_e, token) => cb(token)); },
  onLogout: (cb) => { ipcRenderer.on("logout", () => cb()); },
});
