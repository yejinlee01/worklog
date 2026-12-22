import { useState, type FormEvent } from "react";
import type { Notify } from "./App";
import { calendarLink, usualStart } from "./habit";
import { useMode } from "./mode";
import type { Day, Days } from "./model";

/** 앞으로 올 날짜를 열었을 때 그날의 예정 시간을 정한다. */
export default function Plan({ days, date, synced, update, notify }: {
  days: Days; date: string; synced: boolean; update: (date: string, fn: (d: Day) => Day) => void; notify: Notify;
}) {
  const mode = useMode();
  const saved = days[date]?.plan;
  const [time, setTime] = useState(() => usualStart(days));
  const [open, setOpen] = useState(false);

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!time) return notify("시간을 골라 주세요");
    update(date, (d) => ({ ...d, plan: time }));
  };

  return (
    <section>
      <h3>{mode.planned}</h3>
      {saved ? (
        <>
          <div className="row">
            <span className="span">{saved}</span>
            <button className="text" onClick={() => update(date, (d) => ({ ...d, plan: "" }))}>예정 취소</button>
          </div>
          {!synced && <a className="calendarlink" href={calendarLink(date, saved, mode.event)} target="_blank" rel="noopener noreferrer">구글 캘린더에 넣고 알림 받기</a>}
        </>
      ) : !open ? <button className="add" onClick={() => setOpen(true)}>{mode.planned} 시간 정하기</button> : (
        <form className="planform" onSubmit={save}>
          <label>시간<input id="plan-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <button className="solid full">예정 저장</button>
        </form>
      )}
    </section>
  );
}
