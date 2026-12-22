import { useRef } from "react";
import { WORK, WORKOUT, type Mode } from "./mode";

/** 작업 ↔ 운동 토글스위치. 누르거나 손잡이를 밀어서 바꾼다. live는 지금 기록 중인 쪽. */
export default function ModeSwitch({ mode, live, onChange }: { mode: Mode; live: Mode[]; onChange: (m: Mode) => void }) {
  const from = useRef<number | null>(null);
  const slid = useRef(false);
  const on = mode === WORKOUT;
  const label = (m: Mode) => <span data-for={m.key} className={m === mode ? "now" : undefined}>{m.tab}{live.includes(m) && <i />}</span>;
  return (
    <button className="switch" role="switch" aria-checked={on} aria-label="운동 캘린더"
      aria-description={live.map((m) => m.doing).join(", ") || undefined}
      onPointerDown={(e) => { from.current = e.clientX; slid.current = false; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => {
        if (from.current === null) return;
        const dx = e.clientX - from.current;
        if (Math.abs(dx) < 14) return;
        from.current = null;
        slid.current = true; // 민 뒤에 따라오는 click은 무시한다
        if (dx > 0 !== on) onChange(dx > 0 ? WORKOUT : WORK);
      }}
      onPointerUp={() => { from.current = null; }}
      onPointerCancel={() => { from.current = null; }}
      onClick={() => { if (slid.current) slid.current = false; else onChange(on ? WORK : WORKOUT); }}>
      {label(WORK)}
      <svg viewBox="0 0 56 32" width="56" height="32" aria-hidden="true">
        <rect width="56" height="32" rx="16" className="track" />
        <circle cx="16" cy="16" r="12" className="knob" />
      </svg>
      {label(WORKOUT)}
    </button>
  );
}
