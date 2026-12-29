import { useCallback, useEffect, useState } from "react";

type Pip = { requestWindow(options: { width: number; height: number }): Promise<Window>; window: Window | null };
const pip = (window as { documentPictureInPicture?: Pip }).documentPictureInPicture;

/** 작은 창이 떠 있는 동안에는 새 버전이 나와도 새로 열지 않는다. 새로 열면 작은 창이 닫힌다. */
export const miniOpen = () => !!pip?.window;

/** 다른 창 위에 늘 떠 있는 작은 창. PC의 크롬과 엣지에서만 된다. */
export function useMini(mode: string) {
  const [win, setWin] = useState<Window | null>(null);
  const open = useCallback(async () => {
    const w = await pip!.requestWindow({ width: 360, height: 480 });
    document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style').forEach((el) => {
      const copy = el.cloneNode(true) as typeof el;
      if ("href" in el && "href" in copy) copy.href = el.href; // 작은 창에는 주소가 없어 전체 주소로 적는다
      w.document.head.append(copy);
    });
    w.document.documentElement.lang = "ko";
    w.document.documentElement.dataset.theme = "light"; // PC가 다크 모드여도 흰 종이로 보인다
    w.document.title = document.title;
    w.addEventListener("pagehide", () => setWin(null));
    setWin(w);
  }, []);
  useEffect(() => { if (win) win.document.documentElement.dataset.mode = mode; }, [win, mode]);
  return { supported: !!pip, win, open, close: () => win?.close() };
}
