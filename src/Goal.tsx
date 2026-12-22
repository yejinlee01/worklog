import { useState, type FormEvent } from "react";
import { weekDates, weekOf } from "./habit";
import { useMode } from "./mode";
import { dayTotal, fmtDur, type Days } from "./model";

/** 이번 주(일요일부터)에 채울 시간과 지금까지 채운 시간 */
export default function Goal({ days, now, today, goal, onSave }: { days: Days; now: number; today: string; goal: number; onSave: (hours: number) => void }) {
  const mode = useMode();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const total = weekDates(weekOf(today)).reduce((n, d) => n + dayTotal(days[d], now), 0), want = goal * 3600e3;

  if (editing) {
    const hours = Number(text), ok = hours >= 0.5 && hours <= 168;
    const save = (e: FormEvent) => { e.preventDefault(); if (ok) { onSave(Math.round(hours * 2) / 2); setEditing(false); } };
    return (
      <form className="goal inline" onSubmit={save}>
        <label htmlFor="goal">일주일에</label>
        <input id="goal" type="number" inputMode="decimal" min="0.5" max="168" step="0.5" autoFocus value={text} onChange={(e) => setText(e.target.value)} />
        <span>시간</span>
        <button type="button" className="text" onClick={() => { if (goal) onSave(0); setEditing(false); }}>{goal ? "없애기" : "취소"}</button>
        <button className="solid" disabled={!ok}>저장</button>
      </form>
    );
  }
  const edit = () => { setText(goal ? String(goal) : ""); setEditing(true); };
  if (!goal) return <button className="text goalset" onClick={edit}>주간 {mode.tab} 목표 정하기</button>;
  const done = total >= want;
  return (
    <div className="goal">
      <p><span>이번 주 <b>{fmtDur(total)}</b> / {fmtDur(want)}{done ? " · 목표를 채웠어요" : ""}</span>
        <button className="text" aria-label="주간 목표 바꾸기" onClick={edit}>바꾸기</button></p>
      <div className="meter" role="progressbar" aria-label="이번 주 목표" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.floor((total / want) * 100))}>
        <i style={{ width: `${Math.min(100, (total / want) * 100)}%` }} />
      </div>
    </div>
  );
}
