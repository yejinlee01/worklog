import { createRoot } from "react-dom/client";
import App from "./App";
import { desk } from "./desk";
import { openStore } from "./store";
import { startPwa, startUpdates } from "./pwa";
import "./style.css";

if (import.meta.env.PROD && import.meta.env.MODE !== "preview") { startPwa(); startUpdates(); }

if (desk) Object.assign(document.documentElement.dataset, { desk: "", theme: "light" });

const root = createRoot(document.getElementById("root")!);
// Firebase 설정이 있으면 구글 로그인으로, 없으면 미리보기(로그인 없음)로 연다.
if (import.meta.env.VITE_FIREBASE_CONFIG) void import("./Gate").then(({ default: Gate }) => root.render(<Gate />));
else root.render(<App openStore={openStore} />);
