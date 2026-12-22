import { useState } from "react";
import { useMode } from "./mode";
import { parseDate, type Days } from "./model";
import { collect, usedTags } from "./tags";

const name = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short" });

/** 태그 하나를 골라 그동안 한 일을 날짜별로 모아 본다. */
export default function TagView({ days, today, onSelect }: { days: Days; today: string; onSelect: (date: string) => void }) {
  const mode = useMode();
  const used = usedTags(days);
  const [picked, setPicked] = useState(used[0]);
  const tag = used.includes(picked) ? picked : used[0];

  if (!tag)
    return (
      <div className="empty">
        <h2>아직 붙인 {mode.tagName} 없어요</h2>
        <p>{mode.todo}이나 {mode.note} 옆의 ‘{mode.tagTab}’를 눌러 붙이면 이곳에서 모아 볼 수 있어요.</p>
      </div>
    );

  const { done, left, count } = collect(days, tag);
  const list = (rows: typeof done) => (
    <ul className="collected">
      {rows.map((d) => (
        <li key={d.date}>
          <button onClick={() => onSelect(d.date)}>
            <span className="wd">{d.date.slice(0, 4) !== today.slice(0, 4) && `${d.date.slice(0, 4)}년 `}{name.format(parseDate(d.date))}</span>
            {d.todos.map((t) => <span key={t.id}>{t.text}</span>)}
            {d.whole && !d.todos.length && <span className="left">하루 전체에 붙인 {mode.tagTab}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="tagview">
      <div className="tags" role="group" aria-label={`${mode.tagTab} 고르기`}>
        {used.map((t) => <button key={t} aria-pressed={t === tag} onClick={() => setPicked(t)}>{t}</button>)}
      </div>
      <h2 aria-live="polite">{tag}</h2>
      <p className="summary">{done.length ? <>{count > 0 && <>한 일 <b>{count}개</b> · </>}<b>{done.length}일</b></> : "아직 끝낸 일이 없어요"}</p>
      {done.length > 0 && list(done)}
      {left.length > 0 && <section><h3>남은 {mode.todo}</h3>{list(left)}</section>}
    </div>
  );
}
