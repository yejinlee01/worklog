import { dday } from "./due";
import { weekDates } from "./habit";
import { useMode } from "./mode";
import { dayTotal, fmtDur, parseDate, type Days } from "./model";
import { Ring } from "./Pencil";

const name = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long" });
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** 한 주를 날짜별로 펼쳐 한 일까지 보여 준다. */
export default function Week({ week, days, now, today, selected, onSelect }: {
  week: string; days: Days; now: number; today: string; selected: string | null; onSelect: (date: string) => void;
}) {
  const mode = useMode();
  return (
    <ul className="weeklist">
      {weekDates(week).map((date) => {
        const day = days[date], d = parseDate(date);
        const came = !!day?.sessions.length;
        const planned = !!day?.plan && !came && date >= today;
        const done = day?.todos.filter((t) => t.done) ?? [], left = day?.todos.filter((t) => !t.done) ?? [];
        return (
          <li key={date}>
            <button aria-current={date === today ? "date" : undefined} aria-pressed={date === selected}
              aria-label={`${name.format(d)}, ${came ? `${mode.count} ${fmtDur(dayTotal(day, now))}` : planned ? `${day!.plan} ${mode.planned}` : mode.none}`}
              aria-describedby={done.length + left.length ? `w-${date}` : undefined} onClick={() => onSelect(date)}>
              <span className="wd">{WEEK[d.getDay()]}</span>
              <span className="num">
                {came && <Ring seed={date} draw={day!.sessions.some((s) => !s.inManual && now - s.in < 8000)} />}
                <b>{d.getDate()}</b>
              </span>
              <span className="did" id={`w-${date}`}>
                {done.map((t) => <span key={t.id}>{t.text}</span>)}
                {left.map((t) => <span key={t.id} className="left">{t.text}{t.due && ` · ${dday(t.due, today)}`}</span>)}
              </span>
              <span className="hrs">{came ? fmtDur(dayTotal(day, now)) : planned ? `${day!.plan} 예정` : ""}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
