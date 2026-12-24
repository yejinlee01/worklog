import { useState } from "react";
import type { Notify } from "./App";
import { dday } from "./due";
import { useMode } from "./mode";
import { parseDate, toggleTodo, type Day, type Days, type Todo } from "./model";
import TagOrder, { type Rename } from "./TagOrder";
import { cleanTag, collect, usedTags } from "./tags";
import type { SaveState } from "./useWorklog";

const name = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short" });

/** 태그 하나를 골라 그동안 한 일을 날짜별로 모아 보고, 바로 체크한다. */
export default function TagView({ days, order, reorder, rename, today, save, onSelect, update, notify, retry }: {
  days: Days; order: string[]; reorder: (tags: string[]) => Promise<void>; rename: Rename; today: string; save: SaveState; onSelect: (date: string) => void;
  update: (date: string, fn: (d: Day) => Day) => void; notify: Notify; retry: () => void;
}) {
  const mode = useMode();
  const used = usedTags(days, order);
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const tag = picked !== null && used.includes(picked) ? picked : used[0];

  if (!tag)
    return (
      <div className="empty">
        <h2>아직 붙인 {mode.tagName} 없어요</h2>
        <p>{mode.todo}이나 {mode.note} 옆의 ‘{mode.tagTab}’를 눌러 붙이면 이곳에서 모아 볼 수 있어요.</p>
      </div>
    );

  const { done, left, count } = collect(days, tag);
  const toggle = (date: string, t: Todo) => {
    const flip = () => update(date, (d) => toggleTodo(d, t.id));
    flip();
    notify(t.done ? `‘${t.text}’ ${mode.todo}로 되돌렸어요` : `‘${t.text}’ 끝냈어요`, flip);
    requestAnimationFrame(() => document.getElementById(`tagged-${t.id}`)?.focus({ preventScroll: true }));
  };
  const list = (rows: typeof done) => (
    <ul className="collected todos">
      {rows.map((d) => (
        <li key={d.date}>
          <button className="wd" onClick={() => onSelect(d.date)}>{d.date.slice(0, 4) !== today.slice(0, 4) && `${d.date.slice(0, 4)}년 `}{name.format(parseDate(d.date))}</button>
          {d.todos.map((t) => (
            <label key={t.id}>
              <input id={`tagged-${t.id}`} type="checkbox" checked={t.done} onChange={() => toggle(d.date, t)} />
              <span>{t.text}{t.due && !t.done && <small>마감 {dday(t.due, today)}</small>}</span>
            </label>
          ))}
          {d.whole && !d.todos.length && <p className="hint">하루 전체에 붙인 {mode.tagTab}</p>}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="tagview">
      {editing && <TagOrder tags={used} onOrder={reorder} onRename={(from, to) => {
        const error = rename(from, to);
        if (!error && from === tag) setPicked(cleanTag(to));
        return error;
      }} />}
      <div className="tags" role="group" aria-label={`${mode.tagTab} 고르기`}>
        {!editing && used.map((t) => <button key={t} aria-pressed={t === tag} onClick={() => setPicked(t)}>{t}</button>)}
        <button className="text" onClick={() => { setPicked(tag); setEditing(!editing); }}>{editing ? "편집 끝내기" : `${mode.tagTab} 편집`}</button>
      </div>
      <h2 aria-live="polite">{tag}</h2>
      <p className="summary">{done.length ? <>{count > 0 && <>한 일 <b>{count}개</b> · </>}<b>{done.length}일</b></> : "아직 끝낸 일이 없어요"}</p>
      {save === "error" && <p className="notice" role="alert">저장하지 못했어요. <button className="text" onClick={retry}>다시 저장</button></p>}
      {left.length > 0 && <section><h3>남은 {mode.todo}</h3>{list(left)}</section>}
      {done.length > 0 && <section><h3>한 일</h3>{list(done)}</section>}
    </div>
  );
}
