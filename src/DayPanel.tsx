import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Notify } from "./App";
import { buildSession, dayTotal, emptyDay, fmtDur, hm, isStale, parseDate, toggleTodo, ymd, type Day, type Days, type Session, type Todo } from "./model";
import { useMode } from "./mode";
import Plan from "./Plan";
import TagPicker from "./TagPicker";
import { allTags, tagsOf } from "./tags";
import type { SaveState } from "./useWorklog";

const title = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long" });

type Update = (date: string, fn: (d: Day) => Day) => void;
/** 못 끝낸 할 일을 다음날로 넘기고, 알릴 말과 되돌리기를 돌려준다. */
type Carry = (date: string) => { text: string; undo: () => void };

export default function DayPanel({ date, days, now, disabled, save, synced, hidden, hideTag, carry, update, notify, retry, onClose }: {
  date: string; days: Days; now: number; disabled: boolean; save: SaveState;
  hidden: string[]; hideTag: (tag: string, hide: boolean) => Promise<void>;
  /** 구글 캘린더에 연결돼 있으면 예정이 저절로 들어간다 */
  synced: boolean; carry: Carry; update: Update; notify: Notify; retry: () => void; onClose?: () => void;
}) {
  const day = days[date] ?? emptyDay(date);
  const total = dayTotal(day, now);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (onClose) heading.current?.focus(); }, []); // 시트가 열릴 때 한 번

  return (
    <div className="day">
      <div className="dayhead">
        <h2 ref={heading} tabIndex={-1}>{title.format(parseDate(date))}</h2>
        {onClose && <button className="text" onClick={onClose}>완료</button>}
      </div>
      <fieldset disabled={disabled}>
        <Times {...{ date, day, days, now, total, carry, update, notify }} />
        <Todos {...{ date, day, days, hidden, hideTag, update, notify }} />
        {date > ymd(now) && <Plan {...{ date, days, synced, update, notify }} />}
        <OldTags {...{ date, day, update }} />
      </fieldset>
      <p className="saved" role="status">
        {save === "error" ? <>저장하지 못했어요. <button className="text" onClick={retry}>다시 저장</button></>
          : save === "saving" ? "저장 중…" : "쓰는 대로 자동 저장돼요"}
      </p>
    </div>
  );
}

function Times({ date, day, days, now, total, carry, update, notify }: {
  date: string; day: Day; days: Days; now: number; total: number; carry: Carry; update: Update; notify: Notify;
}) {
  const mode = useMode();
  const [editing, setEditing] = useState<string | null>(null); // 세션 id 또는 "new"
  const sessions = [...day.sessions].sort((a, b) => a.in - b.in);

  const commit = (s: Session) => {
    update(date, (d) => ({ ...d, sessions: [...d.sessions.filter((x) => x.id !== s.id), s] }));
    setEditing(null);
    // 비어 있던 퇴근 시간을 적은 것도 퇴근이다
    if (s.out !== null && day.sessions.some((x) => x.id === s.id && x.out === null)) {
      const { text, undo } = carry(date);
      if (text) notify(text, undo);
    }
  };
  const remove = (s: Session) => {
    update(date, (d) => ({ ...d, sessions: d.sessions.filter((x) => x.id !== s.id) }));
    setEditing(null);
    notify(`${mode.punch} 기록을 지웠어요`, () => update(date, (d) => ({ ...d, sessions: [...d.sessions, s] })));
  };

  const quick = (min: number) => {
    const t = Date.now();
    const r = buildSession(days, date, hm(t - min * 60e3), hm(t), null, t, mode);
    if (typeof r === "string") notify(r);
    else {
      commit(r);
      notify(`${min}분을 기록했어요`, () => update(date, (d) => ({ ...d, sessions: d.sessions.filter((x) => x.id !== r.id) })));
    }
  };

  return (
    <section>
      <h3>{mode.punch}{total > 0 && <b>{fmtDur(total)}</b>}</h3>
      <ul className="times">
        {sessions.map((s) => editing === s.id
          ? <li key={s.id}><TimeForm {...{ date, days, now }} prev={s} onSave={commit} onCancel={() => setEditing(null)} onRemove={() => remove(s)} /></li>
          : (
            <li key={s.id} className="row">
              <span className="span">
                <Time t={s.in} manual={s.inManual} />
                <span aria-hidden="true">–</span>
                {s.out === null ? <em>{isStale(s, now) ? `${mode.out} 시간 없음` : mode.doing}</em>
                  : <Time t={s.out} manual={s.outManual} next={ymd(s.out) !== date} />}
              </span>
              <button className="text" aria-label={`${hm(s.in)} ${mode.in} 기록 수정`} onClick={() => setEditing(s.id)}>
                {s.out === null ? `${mode.out} 입력` : "수정"}
              </button>
            </li>
          ))}
      </ul>
      {mode.quick.length > 0 && date === ymd(now) && !sessions.some((s) => s.out === null) && (
        <div className="tags quick" role="group" aria-label="방금 끝낸 운동 기록">
          <span>방금 했어요</span>
          {mode.quick.map((m) => <button key={m} onClick={() => quick(m)}>{m}분</button>)}
        </div>
      )}
      {editing === "new"
        ? <TimeForm {...{ date, days, now }} prev={null} onSave={commit} onCancel={() => setEditing(null)} />
        : date <= ymd(now) && <button className="add" onClick={() => setEditing("new")}>시간 직접 입력</button>}
    </section>
  );
}

const Time = ({ t, manual, next }: { t: number; manual: boolean; next?: boolean }) => (
  <span className="time">{next && <small>다음 날 </small>}{hm(t)}{manual && <small className="manual">직접 입력</small>}</span>
);

function TimeForm({ date, days, now, prev, onSave, onCancel, onRemove }: {
  date: string; days: Days; now: number; prev: Session | null;
  onSave: (s: Session) => void; onCancel: () => void; onRemove?: () => void;
}) {
  const mode = useMode();
  const [a, setA] = useState(prev ? hm(prev.in) : "");
  const [b, setB] = useState(prev?.out ? hm(prev.out) : "");
  const [error, setError] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = buildSession(days, date, a, b, prev, Math.max(now, Date.now()), mode);
    if (typeof r === "string") setError(r);
    else onSave(r);
  };
  return (
    <form className="timeform" onSubmit={submit}>
      <label>{mode.in}<input id="time-in" type="time" value={a} onChange={(e) => setA(e.target.value)} /></label>
      <label>{mode.out}<input id="time-out" type="time" value={b} onChange={(e) => setB(e.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        {onRemove && <button type="button" className="text danger" onClick={onRemove}>삭제</button>}
        <button type="button" className="text" onClick={onCancel}>취소</button>
        <button className="solid">시간 저장</button>
      </div>
    </form>
  );
}

/** 할 일과 작업 내용은 같은 목록이다. 체크하면 작업 내용으로 넘어가고, 풀면 할 일로 돌아온다. */
function Todos({ date, day, days, hidden, hideTag, update, notify }: {
  date: string; day: Day; days: Days; hidden: string[]; hideTag: (tag: string, hide: boolean) => Promise<void>; update: Update; notify: Notify;
}) {
  const mode = useMode();
  const [text, setText] = useState("");
  const [tags, setTags] = useState<string[]>([]); // 지금 적는 할 일에 붙일 태그
  const [tagging, setTagging] = useState<string | null>(null); // 태그를 고치는 할 일
  const all = allTags(days, mode, hidden);
  const hide = (tag: string, on: boolean) => hideTag(tag, on).catch(() => notify("바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요"));
  const picker = {
    all,
    onRemove: (tag: string) => {
      void hide(tag, true);
      setTags((list) => list.filter((x) => x !== tag));
      notify(`‘${tag}’ 지웠어요. 붙인 기록은 남아요`, () => void hide(tag, false));
    },
    onCreate: (tag: string) => { if (hidden.includes(tag)) void hide(tag, false); }, // 지운 이름으로 다시 만들면 되살린다
  };
  const set = (fn: (t: Todo[]) => Todo[]) => update(date, (d) => ({ ...d, todos: fn(d.todos) }));
  const remove = (t: Todo) => {
    const i = day.todos.indexOf(t);
    set((list) => list.filter((x) => x.id !== t.id));
    notify(`‘${t.text}’ 지웠어요`, () => set((list) => [...list.slice(0, i), t, ...list.slice(i)]));
  };
  const toggle = (t: Todo) => {
    update(date, (d) => toggleTodo(d, t.id));
    requestAnimationFrame(() => document.getElementById(`todo-${t.id}`)?.focus({ preventScroll: true }));
  };
  const note = (t: Todo) => [
    tagsOf(t).join(", "),
    !t.done && t.carried && `${Number(t.carried.slice(5, 7))}월 ${Number(t.carried.slice(8))}일에서 넘어왔어요`,
  ].filter(Boolean).join(" · ");
  const list = (done: boolean) => (
    <ul className="todos">
      {day.todos.filter((t) => t.done === done).map((t) => (
        <li key={t.id}>
          <div className="row">
            <label>
              <input id={`todo-${t.id}`} type="checkbox" checked={t.done} onChange={() => toggle(t)} />
              <span>{t.text}{note(t) && <small>{note(t)}</small>}</span>
            </label>
            <button className="text" aria-expanded={tagging === t.id} aria-label={`${t.text} ${mode.tagTab}`} onClick={() => setTagging(tagging === t.id ? null : t.id)}>{tagging === t.id ? "닫기" : mode.tagTab}</button>
            <button className="text" aria-label={`${t.text} 삭제`} onClick={() => remove(t)}>삭제</button>
          </div>
          {tagging === t.id && <TagPicker id="tag-edit" label={`${t.text} ${mode.tagTab}`} {...picker} value={tagsOf(t)}
            onChange={(next) => set((list) => list.map((x) => (x.id === t.id ? { ...x, tags: next } : x)))} />}
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <section>
        <h3>{mode.todo}</h3>
        {list(false)}
        <form className="inline" onSubmit={(e) => {
          e.preventDefault();
          const v = text.trim();
          if (v) set((l) => [...l, { id: crypto.randomUUID(), text: v, done: false, ...(tags.length > 0 && { tags }) }]);
          setText("");
          setTags([]);
        }}>
          <input id="todo-new" aria-label={`새 ${mode.todo}`} placeholder={mode.todoPlaceholder} maxLength={200} enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="text">추가</button>
        </form>
        {text.trim() && <TagPicker id="tag-new" label={`새 ${mode.todo} ${mode.tagTab}`} {...picker} value={tags} onChange={setTags} />}
      </section>
      <section className="work">
        <h3>{mode.note}</h3>
        {day.todos.some((t) => t.done) ? list(true) : <p className="hint">{mode.noteEmpty}</p>}
      </section>
    </>
  );
}

/** 예전에 하루 전체에 단 태그. 달려 있는 날에만 보이고, 떼어 낼 수만 있다. */
function OldTags({ date, day, update }: { date: string; day: Day; update: Update }) {
  const mode = useMode();
  if (!day.tags.length) return null;
  return (
    <section>
      <h3>하루 전체에 붙인 {mode.tagTab}</h3>
      <ul>
        {day.tags.map((t) => (
          <li key={t} className="row">{t}<button className="text" aria-label={`${t} 떼기`} onClick={() => update(date, (d) => ({ ...d, tags: d.tags.filter((x) => x !== t) }))}>떼기</button></li>
        ))}
      </ul>
    </section>
  );
}
