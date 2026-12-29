import { useSyncExternalStore } from "react";
import { desk } from "./desk";

type PromptEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let saved: PromptEvent | null = null;
const listeners = new Set<() => void>();
const set = (e: PromptEvent | null) => { saved = e; listeners.forEach((f) => f()); };

const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installed = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** 배포판에서만 켠다. 브라우저가 설치 창을 띄울 수 있다고 알리는 순간을 놓치지 않게 화면보다 먼저 부른다. */
export const startPwa = () => {
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); set(e as PromptEvent); });
  addEventListener("appinstalled", () => set(null));
  if (!("serviceWorker" in navigator)) return;
  addEventListener("load", async () => {
    try {
      await navigator.serviceWorker.register("./sw.js");
      const { active } = await navigator.serviceWorker.ready;
      active?.postMessage(performance.getEntriesByType("resource").map((r) => r.name));
    } catch { /* 설치와 오프라인 실행만 안 될 뿐 앱은 그대로 쓴다 */ }
  });
};

/** 휴대폰에서는 앱을 껐다 켜도 옛 화면이 그대로 떠오른다. 다시 볼 때 새 버전이 있으면 새로 연다. 적던 글이 있으면 다음으로 미룬다. */
export const startUpdates = () => {
  document.addEventListener("visibilitychange", () => void update());
  if (!desk) return;
  setTimeout(() => void update(), 5000); // 저장해 둔 옛 화면으로 켜졌을 수 있다
  setInterval(() => void update(), 5 * 60e3); // 위젯은 늘 보이는 채로 있다
};
const update = async () => {
  if (document.visibilityState !== "visible") return;
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute("src");
  try {
    const res = await fetch("./", { cache: "no-cache" });
    if (!script || !res.ok || (await res.text()).includes(script)) return;
    const writing = [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input:not([type=checkbox]), textarea")].some((el) => (el.value && !("saved" in el.dataset)) || el === document.activeElement);
    if (!writing) location.reload();
  } catch { /* 인터넷이 없으면 지금 화면을 그대로 쓴다 */ }
};

/** prompt: 버튼으로 바로 설치, ios: 사파리 메뉴로 설치, null: 이미 설치했거나 지원하지 않음 */
export const useInstall = () => {
  const event = useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => saved);
  if (import.meta.env.MODE === "preview" || installed) return null;
  if (event) return { kind: "prompt" as const, run: async () => { await event.prompt(); set(null); } };
  return ios ? { kind: "ios" as const } : null;
};
