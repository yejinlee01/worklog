import { useState, type FormEvent } from "react";
import type { Notify } from "./App";
import { calendarLink, nextDay, nextPlan, usualStart } from "./habit";
import { useMode } from "./mode";
import { parseDate, type Day, type Days } from "./model";

const name = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short" });
type Update = (date: string, fn: (d: Day) => Day) => void;

/** 다음 출근 날짜와 시간, 첫 할 일을 미리 정한다. fixed가 있으면 그 날짜의 예정만 다룬다. */
export default function Plan({ days, today, fixed, update, notify }: {
  days: Days; today: string; fixed?: string; update: Update; notify: Notify;
}) {
  const mode = useMode();
  const saved = fixed ? (days[fixed]?.plan ? days[fixed] : undefined) : nextPlan(days, today);
  const [date, setDate] = useState(fixed ?? nextDay(today));
  const [time, setTime] = useState(() => usualStart(days));
  const [task, setTask] = useState("");

  const [open, setOpen] = useState(false);

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!time || !(date > today)) return notify("내일 이후의 날짜와 시간을 골라 주세요");
    const text = task.trim();
    update(date, (d) => ({ ...d, plan: time, todos: text ? [...d.todos, { id: crypto.randomUUID(), text, done: false }] : d.todos }));
    setTask("");
  };

  return (
    <section>
      <h3>{fixed ? mode.planned : mode.next}</h3>
      {saved ? (
        <>
          <div className="row">
            <span className="span">{name.format(parseDate(saved.date))} {saved.plan}</span>
            <button className="text" onClick={() => update(saved.date, (d) => ({ ...d, plan: "" }))}>예정 취소</button>
          </div>
          <a className="calendarlink" href={calendarLink(saved.date, saved.plan, mode.event)} target="_blank" rel="noopener noreferrer">구글 캘린더에 넣고 알림 받기</a>
        </>
      ) : !open ? <button className="add" onClick={() => setOpen(true)}>{fixed ? `${mode.planned} 시간 정하기` : `${mode.next} 정하기`}</button> : (
        <form className="planform" onSubmit={save}>
          {!fixed && <label>날짜<input id="plan-date" type="date" min={nextDay(today)} value={date} onChange={(e) => setDate(e.target.value)} /></label>}
          <label>시간<input id="plan-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
          {!fixed && <label className="full">{mode.key === "work" ? "가장 먼저 할 일" : "무슨 운동을 할까요?"}<input id="plan-task" maxLength={200} placeholder="비워 둬도 돼요" value={task} onChange={(e) => setTask(e.target.value)} /></label>}
          <button className="solid full">예정 저장</button>
        </form>
      )}
    </section>
  );
}
