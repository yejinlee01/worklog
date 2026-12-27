import { useState, type ReactNode } from "react";

const KEY = "worklog.folds";
const read = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; } };

/** 제목을 눌러 접었다 편다. 접어 둔 것은 이 기기에서 기억한다. */
export default function Fold({ id, title, start = false, children }: { id: string; title: ReactNode; start?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(() => read()[id] ?? start);
  return (
    <details open={open} onToggle={(e) => {
      const now = e.currentTarget.open;
      if (now === open) return;
      setOpen(now);
      try { localStorage.setItem(KEY, JSON.stringify({ ...read(), [id]: now })); } catch { /* 다음에 처음 모습으로 열린다 */ }
    }}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}

/** 체크해서 자리를 옮긴 할 일에 초점을 둔다. 접힌 곳으로 들어갔으면 그 제목에 둔다. */
export const refocus = (id: string) => requestAnimationFrame(() => {
  const el = document.getElementById(id);
  (el?.closest("details:not([open])")?.querySelector("summary") ?? el)?.focus({ preventScroll: true });
});
