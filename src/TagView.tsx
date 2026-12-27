import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Notify } from "./App";
import Check from "./Check";
import { dday } from "./due";
import Fold, { refocus } from "./Fold";
import LineInput from "./LineInput";
import { useMode } from "./mode";
import { parseDate, toggleTodo, type Day, type Days, type Todo } from "./model";
import { byAge, reorderProjects, waiting, type Project, type Want } from "./projects";
import TagOrder, { type Rename } from "./TagOrder";
import { cleanTag, collect, viewTags, type TagChange } from "./tags";
import type { SaveState } from "./useWorklog";

const name = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short" });
type Rows = ReturnType<typeof collect>["done"];

/** 태그마다 할 일을 적어 두고 체크한다. 체크한 것은 그날의 한 일이 된다. 작업 태그는 프로젝트로 나눌 수 있다. */
export default function TagView({ days, tags, projects, wants, saveTags, doneOn, order, reorder, rename, today, save, onSelect, update, notify, retry }: {
  days: Days; tags: string[]; projects: Project[]; wants: Want[]; saveTags: (change: TagChange) => void;
  /** 체크한 일을 적을 날. 자정을 넘겨 작업 중이면 출근한 날이다. */
  doneOn: string;
  order: string[]; reorder: (tags: string[]) => Promise<void>; rename: Rename; today: string; save: SaveState; onSelect: (date: string) => void;
  update: (date: string, fn: (d: Day) => Day) => void; notify: Notify; retry: () => void;
}) {
  const mode = useMode();
  const open = waiting(wants, days);
  const shown = viewTags(days, order, [...projects, ...open], tags);
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<string | null>(null); // 고치는 프로젝트 id 또는 "new"
  const [adding, setAdding] = useState<string | null>(null); // 할 일을 적고 있는 프로젝트 id
  const [fixing, setFixing] = useState<string | null>(null); // 글을 고치는 할 일 id
  const [sorting, setSorting] = useState(false); // 프로젝트 순서를 바꾸는 중
  const tag = picked !== null && shown.includes(picked) ? picked : shown[0];

  if (!tag)
    return (
      <div className="empty">
        <h2>고를 {mode.tagName} 없어요</h2>
        <p>캘린더에서 {mode.todo}을 적을 때 {mode.tagTab}를 만들면 이곳에서 모아 볼 수 있어요.</p>
      </div>
    );

  const own = byAge(projects.filter((p) => p.tag === tag));
  const ids = new Set(own.map((p) => p.id));
  const groupOf = (x: { project?: string }) => (x.project && ids.has(x.project) ? x.project : undefined);
  const { done, left, count } = collect(days, tag);
  const mine = byAge(open.filter((w) => w.tag === tag));
  const pick = (rows: Rows, group?: string) =>
    rows.map((d) => ({ ...d, whole: d.whole && !group, todos: d.todos.filter((t) => groupOf(t) === group) })).filter((d) => d.whole || d.todos.length);
  const stray = own.length ? mine.filter((w) => !groupOf(w)) : []; // 프로젝트를 만들기 전에 적어 둔 것
  // 프로젝트로 나눈 태그에서는, 캘린더에 적은 프로젝트 없는 할 일은 캘린더에서만 본다
  const todoCount = mine.length + left.reduce((n, d) => n + d.todos.filter((t) => !own.length || groupOf(t)).length, 0);
  const pages = own.reduce((n, p) => n + p.pages, 0);

  const put = (date: string, todo: Todo) => update(date, (d) => ({ ...d, todos: [...d.todos.filter((x) => x.id !== todo.id), todo] }));
  const drop = (date: string, id: string) => update(date, (d) => ({ ...d, todos: d.todos.filter((x) => x.id !== id) }));
  const finish = (w: Want) => {
    put(doneOn, { id: w.id, text: w.text, done: true, tags: [tag], ...(w.project && { project: w.project }) });
    notify(`‘${w.text}’ 끝냈어요. ${mode.note}에 넣었어요`, () => drop(doneOn, w.id));
    refocus(`tagged-${w.id}`);
  };
  const toggle = (date: string, t: Todo) => {
    // 날짜 없이 적었던 것은 그날 기록에서 빼면 다시 할 일로 돌아온다
    if (t.done && wants.some((w) => w.id === t.id)) {
      drop(date, t.id);
      notify(`‘${t.text}’ ${mode.todo}로 되돌렸어요`, () => put(date, t));
    } else {
      const flip = () => update(date, (d) => toggleTodo(d, t.id));
      flip();
      notify(t.done ? `‘${t.text}’ ${mode.todo}로 되돌렸어요` : `‘${t.text}’ 끝냈어요`, flip);
    }
    refocus(`tagged-${t.id}`);
  };
  const add = (lines: string[], project?: string) => {
    const now = Date.now();
    const list = lines.map((text, i): Want => ({ id: crypto.randomUUID(), tag, text, at: now + i, ...(project && { project }) }));
    const write = (keep: boolean) => saveTags({ wants: Object.fromEntries(list.map((w) => [w.id, keep ? w : null])) });
    write(true);
    if (list.length > 1) notify(`${mode.todo} ${list.length}개로 나눠 적었어요`, () => write(false));
  };
  /** 할 일의 글을 고친다. date가 있으면 그날 기록에 있는 것이다. */
  const rewrite = (id: string, text: string, date?: string) => {
    if (date) update(date, (d) => ({ ...d, todos: d.todos.map((t) => (t.id === id ? { ...t, text } : t)) }));
    const want = wants.find((w) => w.id === id); // 체크를 풀어 할 일로 돌아와도 고친 글이 남게 한다
    if (want) saveTags({ wants: { [id]: { ...want, text } } });
  };
  const fixer = (x: { id: string; text: string }, date?: string) => {
    const close = () => { setFixing(null); refocus(`fix-${x.id}`); };
    return <Fix text={x.text} onCancel={close} onSave={(text) => { if (text !== x.text) rewrite(x.id, text, date); close(); }} />;
  };
  const fixButton = (x: { id: string; text: string }) =>
    <button id={`fix-${x.id}`} className="text" aria-label={`${x.text} 수정`} onClick={() => setFixing(x.id)}>수정</button>;
  const remove = (w: Want) => {
    saveTags({ wants: { [w.id]: null } });
    notify(`‘${w.text}’ 지웠어요`, () => saveTags({ wants: { [w.id]: w } }));
  };
  const saveProject = (old: Project | null, title: string, pages: number) => {
    const p: Project = { id: old?.id ?? crypto.randomUUID(), tag, name: title, pages, at: old?.at ?? Date.now() };
    saveTags({ projects: { [p.id]: p } });
    setForm(null);
    if (!old) setAdding(p.id); // 만들자마자 이어서 적을 수 있게 한다
  };
  const removeProject = (p: Project) => {
    const gone = mine.filter((w) => w.project === p.id);
    const write = (keep: boolean) => saveTags({
      projects: { [p.id]: keep ? p : null }, ...(gone.length > 0 && { wants: Object.fromEntries(gone.map((w) => [w.id, keep ? w : null])) }),
    });
    write(false);
    setForm(null);
    notify(`‘${p.name}’${gone.length ? `과(와) 남은 ${mode.todo} ${gone.length}개를` : "을(를)"} 지웠어요. 한 일은 남아요`, () => write(true));
  };

  const list = (rows: Rows) => rows.length > 0 && (
    <ul className="collected todos">
      {rows.map((d) => (
        <li key={d.date}>
          <button className="wd" onClick={() => onSelect(d.date)}>{d.date.slice(0, 4) !== today.slice(0, 4) && `${d.date.slice(0, 4)}년 `}{name.format(parseDate(d.date))}</button>
          {d.todos.map((t) => (
            <div key={t.id} className="row">
              {fixing === t.id ? fixer(t, d.date) : <>
                <Check id={`tagged-${t.id}`} checked={t.done} onChange={() => toggle(d.date, t)}>
                  {t.text}{t.due && !t.done && <small>마감 {dday(t.due, today)}</small>}
                </Check>
                {fixButton(t)}
              </>}
            </div>
          ))}
          {d.whole && !d.todos.length && <p className="hint">하루 전체에 붙인 {mode.tagTab}</p>}
        </li>
      ))}
    </ul>
  );
  const waitlist = (items: Want[]) => items.length > 0 && (
    <ul className="todos">
      {items.map((w) => (
        <li key={w.id} className="row">
          {fixing === w.id ? fixer(w) : <>
            <Check id={`tagged-${w.id}`} checked={false} onChange={() => finish(w)}>{w.text}</Check>
            {fixButton(w)}
            <button className="text" aria-label={`${w.text} 삭제`} onClick={() => remove(w)}>삭제</button>
          </>}
        </li>
      ))}
    </ul>
  );
  const finishedFold = (group?: string) => {
    const rows = pick(done, group), n = rows.reduce((sum, d) => sum + d.todos.length, 0);
    const title = own.length && !group ? "프로젝트 없이 한 일" : "한 일";
    return rows.length > 0 && <Fold id={group ?? `${mode.key}:${tag}`} title={n ? `${title} ${n}개` : title}>{list(rows)}</Fold>;
  };
  const body = (group?: string, title?: string) => (
      <>
        {waitlist(mine.filter((w) => groupOf(w) === group))}
        {list(pick(left, group))}
        {(!group || adding === group) && <Add key={`${tag} ${group}`} onClose={group ? () => setAdding((now) => (now === group ? null : now)) : undefined} label={title ? `${title} ${mode.todo}` : `${tag} ${mode.todo}`} placeholder={title ? "고칠 점이나 할 일" : `${mode.todo} 적기`} onAdd={(lines) => add(lines, group)} />}
        {finishedFold(group)}
      </>
  );

  const addProject = mode.key === "work" && (
    <div className="addproject">
      {form === "new" ? <ProjectForm project={null} onSave={(title, n) => saveProject(null, title, n)} onCancel={() => setForm(null)} />
        : <button className="add" onClick={() => setForm("new")}>프로젝트 추가</button>}
    </div>
  );

  return (
    <div className="tagview">
      {editing && <TagOrder tags={shown} onOrder={reorder} onRename={(from, to) => {
        const error = rename(from, to);
        if (!error && from === tag) setPicked(cleanTag(to));
        return error;
      }} />}
      <div className="tags" role="group" aria-label={`${mode.tagTab} 고르기`}>
        {!editing && shown.map((t) => <button key={t} aria-pressed={t === tag} onClick={() => { setPicked(t); setForm(null); setSorting(false); setAdding(null); setFixing(null); }}>{t}</button>)}
        <button className="text" onClick={() => { setPicked(tag); setEditing(!editing); }}>{editing ? "편집 끝내기" : `${mode.tagTab} 편집`}</button>
      </div>
      <h2 aria-live="polite">{tag}</h2>
      {own.length > 0 && <p className="summary">프로젝트 <b>{own.length}개</b> · 총 <b>{pages}페이지</b></p>}
      <p className="summary">{mode.todo} <b>{todoCount}개</b> · 한 일 <b>{count}개</b></p>
      {save === "error" && <p className="notice" role="alert">저장하지 못했어요. <button className="text" onClick={retry}>다시 저장</button></p>}
      {own.length > 1 && <button className="text sortprojects" onClick={() => { setForm(null); setSorting(!sorting); }}>{sorting ? "순서 바꾸기 끝내기" : "프로젝트 순서 바꾸기"}</button>}
      {sorting && own.length > 1 ? (
        <TagOrder tags={own.map((p) => p.id)} noun="프로젝트" label={(id) => own.find((p) => p.id === id)?.name ?? ""}
          onOrder={async (next) => saveTags({ projects: reorderProjects(own, next) })} />
      ) : own.map((p) => (
        <section key={p.id} className="project" aria-label={p.name}>
          {form === p.id
            ? <ProjectForm project={p} onSave={(title, n) => saveProject(p, title, n)} onCancel={() => setForm(null)} onRemove={() => removeProject(p)} />
            : <h3><span>{p.name}{p.pages > 0 && <b>{p.pages}페이지</b>}</span>
              <button className="text" aria-label={adding === p.id ? `${p.name} ${mode.todo} 적기 닫기` : `${p.name}에 ${mode.todo} 적기`} aria-expanded={adding === p.id}
                onMouseDown={(e) => e.preventDefault()} onClick={() => setAdding(adding === p.id ? null : p.id)}>{adding === p.id ? "닫기" : `+ ${mode.todo}`}</button>
              <button className="text" aria-label={`${p.name} 수정`} onClick={() => setForm(p.id)}>수정</button></h3>}
          {body(p.id, p.name)}
        </section>
      ))}
      {!own.length && <section><h3>{mode.todo}</h3>{body()}</section>}
      {!sorting && addProject}
      {stray.length > 0 && <section><h3>프로젝트에 넣지 않은 {mode.todo}</h3>{waitlist(stray)}</section>}
      {own.length > 0 && finishedFold()}
    </div>
  );
}

/** onClose가 있으면 비운 채로 다른 곳을 누르거나 Enter, Esc를 누를 때 닫힌다. */
function Add({ label, placeholder, onAdd, onClose }: { label: string; placeholder: string; onClose?: () => void; onAdd: (lines: string[]) => void }) {
  const [text, setText] = useState("");
  const form = useRef<HTMLFormElement>(null);
  return (
    <form className="inline" ref={form} onSubmit={(e) => { e.preventDefault(); if (text.trim()) onAdd([text.trim().slice(0, 200)]); else onClose?.(); setText(""); }}
      onKeyDown={(e) => { if (e.key === "Escape") onClose?.(); }}
      // 누르던 것이 밀려나지 않게 잠시 뒤에 닫는다. 복사하러 다른 앱에 다녀올 때는 초점이 남아 있어 닫히지 않는다.
      onBlur={() => { if (onClose && !text.trim()) setTimeout(() => { if (form.current && !form.current.contains(document.activeElement)) onClose(); }, 250); }}>
      <LineInput label={`새 ${label}`} placeholder={placeholder} value={text} autoFocus={!!onClose} onChange={setText} onLines={(lines) => { onAdd(lines); setText(""); }} />
      <button className="text">추가</button>
    </form>
  );
}

/** 적어 둔 할 일의 글을 그 자리에서 고친다. Enter로 저장하고 Esc로 그만둔다. */
function Fix({ text: old, onSave, onCancel }: { text: string; onSave: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(old);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector("textarea")?.setSelectionRange(old.length, old.length), []); // 글 끝에서 이어 쓴다
  return (
    <form className="inline fix" ref={form} onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSave(text.trim().slice(0, 200)); }}
      onKeyDown={(e) => { if (e.key === "Escape" && !e.nativeEvent.isComposing) onCancel(); }}>
      <LineInput label="할 일 고치기" placeholder={old} value={text} autoFocus onChange={setText} onLines={(lines) => setText(lines.join(" "))} />
      <button type="button" className="text" onClick={onCancel}>취소</button>
      <button className="text">저장</button>
    </form>
  );
}

function ProjectForm({ project, onSave, onCancel, onRemove }: { project: Project | null; onSave: (name: string, pages: number) => void; onCancel: () => void; onRemove?: () => void }) {
  const [title, setTitle] = useState(project?.name ?? "");
  const [pages, setPages] = useState(project?.pages ? String(project.pages) : "");
  const submit = (e: FormEvent) => { e.preventDefault(); if (title.trim()) onSave(title.trim(), Math.min(999, Math.max(0, Math.round(Number(pages) || 0)))); };
  return (
    <form className="projectform" onSubmit={submit}>
      <label>프로젝트 이름<input autoFocus required maxLength={40} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>페이지 수<input type="number" inputMode="numeric" min="0" max="999" value={pages} onChange={(e) => setPages(e.target.value)} /></label>
      <div className="actions">
        {onRemove && <button type="button" className="text danger" onClick={onRemove}>삭제</button>}
        <button type="button" className="text" onClick={onCancel}>취소</button>
        <button className="solid">저장</button>
      </div>
    </form>
  );
}
