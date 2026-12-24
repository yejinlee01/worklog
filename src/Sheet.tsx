import { useEffect, useRef, type ReactNode } from "react";

/** 아래로 밀면 닫히는 창. 내용이 스크롤돼 있을 때는 맨 위이거나 제목 줄을 잡았을 때만 창이 움직인다. */
export default function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const scrim = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const el = sheet.current!, back = scrim.current!;
    let from: { x: number; y: number } | null = null, last = { y: 0, t: 0 }, speed = 0, dy = 0, dragging = false, timer = 0;

    const start = (e: TouchEvent) => {
      if (timer) return;
      const t = e.touches[0];
      if ((e.target as Element).closest(".grip")) { from = null; return; } // 태그를 옮기는 손잡이
      const free = e.touches.length === 1 && (el.scrollTop <= 0 || !!(e.target as Element).closest(".dayhead"));
      if (dragging) settle();
      from = free ? { x: t.clientX, y: t.clientY } : null;
      last = { y: t.clientY, t: e.timeStamp };
      speed = dy = 0;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const t = e.touches[0], x = t.clientX - from.x, y = t.clientY - from.y;
      if (!dragging) {
        if (Math.abs(x) < 6 && Math.abs(y) < 6) return;
        if (y <= Math.abs(x) || !e.cancelable) { from = null; return; } // 위로 스크롤하거나 옆으로 민 것
        dragging = true;
        el.style.transition = "none";
      }
      e.preventDefault();
      dy = Math.max(0, y);
      if (e.timeStamp > last.t) speed = (t.clientY - last.y) / (e.timeStamp - last.t);
      last = { y: t.clientY, t: e.timeStamp };
      el.style.transform = `translateY(${dy}px)`;
      back.style.backgroundColor = `rgb(0 0 0 / ${0.53 * (1 - dy / el.offsetHeight)})`;
    };
    const settle = () => {
      dragging = false;
      from = null;
      el.style.transition = "transform .2s ease-out";
      el.style.transform = back.style.backgroundColor = "";
    };
    const end = (e: TouchEvent) => {
      from = null;
      if (!dragging) return;
      if (e.timeStamp - last.t > 100) speed = 0; // 멈췄다가 뗀 것은 튕긴 것이 아니다
      if (dy < Math.min(120, el.offsetHeight / 3) && !(speed > 0.5 && dy > 24)) return settle();
      dragging = false;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return close.current();
      el.style.transition = "transform .2s ease-out";
      el.style.transform = "translateY(100%)";
      back.style.backgroundColor = "transparent";
      timer = window.setTimeout(() => close.current(), 200);
    };
    const cancel = () => { if (dragging) settle(); from = null; };

    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false }); // 끄는 동안 화면이 함께 스크롤되지 않게 막는다
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", cancel);
    return () => {
      clearTimeout(timer);
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", cancel);
    };
  }, []);

  return (
    <div className="scrim" ref={scrim} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" ref={sheet} role="dialog" aria-modal="true" aria-label={label}>{children}</div>
    </div>
  );
}
