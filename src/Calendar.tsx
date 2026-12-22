import { Ring } from "./Pencil";
import { useMode } from "./mode";
import { dayTotal, fmtDur, monthCells, parseDate, type Days } from "./model";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

export default function Calendar({ month, days, now, today, selected, onSelect }: {
  month: string; days: Days; now: number; today: string; selected: string | null;
  onSelect: (date: string) => void;
}) {
  const mode = useMode();
  return (
    <div className="calendar">
      <div className="week" aria-hidden="true">{WEEK.map((w) => <span key={w}>{w}</span>)}</div>
      <div className="grid">
        {monthCells(month).map((date, i) => {
          if (!date) return <i key={i} />;
          const day = days[date];
          const came = !!day?.sessions.length;
          const total = dayTotal(day, now);
          const did = day?.todos.filter((t) => t.done) ?? [];
          const memo = (did.length ? did : day?.todos ?? []).map((t) => t.text).join(", ") || day?.tags.join(", ") || "";
          const left = day?.todos.filter((t) => !t.done).length ?? 0;
          const written = !!memo;
          const planned = !!day?.plan && !came && date >= today;
          const d = parseDate(date);
          return (
            <button key={date} data-came={came || undefined} data-plan={planned || undefined} aria-current={date === today ? "date" : undefined} aria-pressed={date === selected}
              aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일, ${came ? `${mode.count} ${fmtDur(total)}` : planned ? `${day!.plan} ${mode.planned}` : mode.none}${written ? ", 기록 있음" : ""}${left ? `, 남은 할 일 ${left}개` : ""}`}
              onClick={() => onSelect(date)}>
              <span className="num">
                {came && <Ring seed={date} draw={day!.sessions.some((s) => !s.inManual && now - s.in < 8000)} />}
                <b>{d.getDate()}</b>
              </span>
              {came && <span className="hrs">{total ? mode.key === "work" ? `${(total / 3600e3).toFixed(1)}h` : `${Math.floor(total / 60e3)}분` : ""}</span>}
              {planned && <span className="hrs">{day!.plan}</span>}
              {memo && <span className="memo">{memo}</span>}
              {written && !came && !planned && <span className="dot" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
