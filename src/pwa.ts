import { useSyncExternalStore } from "react";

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

/** prompt: 버튼으로 바로 설치, ios: 사파리 메뉴로 설치, null: 이미 설치했거나 지원하지 않음 */
export const useInstall = () => {
  const event = useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => saved);
  if (import.meta.env.MODE === "preview" || installed) return null;
  if (event) return { kind: "prompt" as const, run: async () => { await event.prompt(); set(null); } };
  return ios ? { kind: "ios" as const } : null;
};
