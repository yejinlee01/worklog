import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { Notify } from "./App";
import Check from "./Check";
import { desk } from "./desk";
import { dday } from "./due";
import { finisher } from "./finish";
import Fix from "./Fix";
import { useMode } from "./mode";
import { toggleTodo, type Day, type Days, type Todo } from "./model";
import { byAge, waiting, type Project, type Want } from "./projects";
import { Add } from "./TagView";
import { tagsOf, type TagChange } from "./tags";

const KEY = "worklog.mini", TODAY = "";
const FOLDED = { width: 240, height: 56 }; // 크롬이 허락하는 가장 작은 크기에 가깝다
/** date가 없으면 아직 날짜 없이 태그에 적어 둔 할 일이다. */
type Row = { id: string; text: string; done: boolean; date?: string; todo?: Todo; want?: Want };
type Group = { key: string; name: string; rows: Row[]; tag?: string; project?: string };

/** 다른 창 위에 떠 있는 할 일. 탭은 오늘과 태그, 그 안의 묶음은 태그나 프로젝트다. 끝낸 일은 그날 동안 제자리에 남는다. */
export default function Mini({ win, days, date, tags, projects, wants, update, saveTags, notify }: {
  win: Window; days: Days; /** 오늘. 자정을 넘겨 작업 중이면 출근한 날이다. */ date: string; tags: string[]; projects: Project[]; wants: Want[];
  update: (date: string, fn: (d: Day) => Day) => void; saveTags: (change: TagChange) => void; notify: Notify;
}) {
  const mode = useMode();
  const [picked, setPicked] = useState(() => { try { return localStorage.getItem(KEY) ?? TODAY; } catch { return TODAY; } });
  const [adding, setAdding] = useState<string | null>(null); // 적고 있는 묶음
  const [fixing, setFixing] = useState<string | null>(null); // 고치고 있는 할 일
  const [folded, setFolded] = useState(false);
  const full = useRef({ width: 0, height: 0 });
  const seen = useRef(new Map<string, number>()); // 처음 보인 차례. 체크해도 자리가 바뀌지 않게 한다
  const [side, setSide] = useState<"left" | "right">("right"); // 위젯 프로그램에서 붙은 가장자리
  const bookmark = useRef<HTMLButtonElement>(null);
  useEffect(() => { void desk?.state().then((s) => { setSide(s.side); setFolded(s.folded); }); }, []);
  useEffect(() => {
    if (desk) return;
    const onResize = () => setFolded(win.innerHeight < 110); // 손으로 줄이거나 늘려도 맞춘다
    win.addEventListener("resize", onResize);
    return () => win.removeEventListener("resize", onResize);
  }, [win]);

  const { finish, toggle } = finisher({ wants, doneOn: date, update, saveTags });
  const tab = tags.includes(picked) ? picked : TODAY;
  const known = new Map(projects.map((p) => [p.id, p]));
  const projectOf = (x: { project?: string }, tag: string) => (x.project && known.get(x.project)?.tag === tag ? x.project : undefined);
  const order = (rows: Row[]) => {
    rows.sort((a, b) => Number(b.done) - Number(a.done)).forEach((r) => { if (!seen.current.has(r.id)) seen.current.set(r.id, seen.current.size); });
    return rows.sort((a, b) => seen.current.get(a.id)! - seen.current.get(b.id)!);
  };
  const row = (date: string) => (todo: Todo): Row => ({ id: todo.id, text: todo.text, done: todo.done, date, todo });

  const groups: Group[] = [];
  if (tab === TODAY) {
    const rows = (days[date]?.todos ?? []).map(row(date)), first = (r: Row) => tagsOf(r.todo!)[0];
    for (const tag of [...new Set([...tags, ...rows.map(first).filter((t) => t !== undefined)])]) {
      const own = rows.filter((r) => first(r) === tag);
      if (own.length) groups.push({ key: `#${tag}`, name: tag, rows: order(own), tag });
    }
    const rest = rows.filter((r) => !first(r));
    if (rest.length || !groups.length) groups.push({ key: "rest", name: groups.length ? `${mode.tagTab} 없음` : "", rows: order(rest) });
  } else {
    const rows: Row[] = [
      ...byAge(waiting(wants, days)).filter((w) => w.tag === tab).map((want): Row => ({ id: want.id, text: want.text, done: false, want })),
      ...Object.values(days).flatMap((d) => d.todos.filter((t) => tagsOf(t).includes(tab) && (d.date === date || !t.done)).map(row(d.date))),
    ];
    const of = (project?: string) => rows.filter((r) => projectOf(r.want ?? r.todo!, tab) === project);
    const own = byAge(projects.filter((p) => p.tag === tab));
    own.forEach((p) => groups.push({ key: p.id, name: p.name, rows: order(of(p.id)), tag: tab, project: p.id }));
    const rest = of(undefined);
    if (rest.length || !own.length) groups.push({ key: "rest", name: own.length ? "프로젝트 없이" : "", rows: order(rest), tag: tab });
  }
  const all = groups.flatMap((g) => g.rows), doneCount = all.filter((r) => r.done).length;

  const press = (r: Row) => {
    if (r.want) finish(r.want);
    else if (tab === TODAY) update(r.date!, (d) => toggleTodo(d, r.id));
    else toggle(r.date!, r.todo!);
  };
  const original = (r: Row) => wants.find((w) => w.id === r.id);
  const rewrite = (r: Row, text: string) => {
    if (r.date) update(r.date, (d) => ({ ...d, todos: d.todos.map((t) => (t.id === r.id ? { ...t, text } : t)) }));
    const want = original(r);
    if (want) saveTags({ wants: { [r.id]: { ...want, text } } });
  };
  const remove = (r: Row) => {
    const want = original(r);
    if (r.date) update(r.date, (d) => ({ ...d, todos: d.todos.filter((t) => t.id !== r.id) }));
    if (want) saveTags({ wants: { [r.id]: null } });
    notify(`‘${r.text}’ 지웠어요`, () => {
      if (want) saveTags({ wants: { [r.id]: want } });
      if (r.date) update(r.date, (d) => ({ ...d, todos: [...d.todos, r.todo!] }));
    });
  };
  const add = (g: Group, lines: string[]) => {
    const now = Date.now();
    if (tab === TODAY) update(date, (d) => ({ ...d, todos: [...d.todos, ...lines.map((text) => ({ id: crypto.randomUUID(), text, done: false, ...(g.tag && { tags: [g.tag] }) }))] }));
    else saveTags({ wants: Object.fromEntries(lines.map((text, i) => {
      const w: Want = { id: crypto.randomUUID(), tag: tab, text, at: now + i, ...(g.project && { project: g.project }) };
      return [w.id, w];
    })) });
  };
  const when = (r: Row) => {
    if (r.done) return null;
    if (r.todo?.due) return <small className={r.todo.due <= date ? "late" : undefined}>{dday(r.todo.due, date)}</small>;
    return r.date && r.date !== date ? <small>{Number(r.date.slice(5, 7))}.{Number(r.date.slice(8))}</small> : null;
  };

  /** 창 테두리까지 더한 크기로 바꾼다. 누른 순간에만 브라우저가 허락한다. */
  const resize = ({ width, height }: { width: number; height: number }) => {
    try { win.resizeTo(width + win.outerWidth - win.innerWidth, height + win.outerHeight - win.innerHeight); } catch { /* 크기는 그대로 두고 내용만 접는다 */ }
  };
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  /** 위젯 프로그램에서 끌어서 크기나 자리를 바꾼다. */
  const dragging = (kind: "size" | "slide") => desk && {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { x: e.screenX, y: e.screenY, moved: false };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d) return;
      const dx = e.screenX - d.x, dy = e.screenY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      desk!.drag(kind, dx, dy, !d.moved);
      d.moved = true;
    },
    onPointerUp: () => { const d = drag.current; drag.current = null; if (kind === "slide" && d && !d.moved) unfold(); },
    onPointerCancel: () => { drag.current = null; },
  };
  const fold = () => {
    if (desk) return setFolded(true); // 책갈피의 너비를 잰 뒤에 줄인다
    full.current = { width: win.innerWidth, height: win.innerHeight };
    setFolded(true);
    resize(FOLDED);
  };
  const unfold = () => {
    setFolded(false);
    if (desk) void desk.unfold();
    else resize(full.current.height > 110 ? full.current : { width: 360, height: 480 });
  };

  const name = tab || "오늘";
  useLayoutEffect(() => { if (folded && bookmark.current) void desk?.fold(bookmark.current.offsetWidth + 12).then(setSide); }, [folded, name, all.length - doneCount]);
  if (folded)
    return <button className="bookmark" ref={bookmark} data-side={side} {...dragging("slide")} onClick={(e) => { if (!desk || !e.detail) unfold(); }} aria-label={`${name} 펼치기, 남은 ${mode.todo} ${all.length - doneCount}개`}><Tick /><b>{name}</b><span>+{all.length - doneCount}</span></button>;
  return (
    <div className="mini">
      <div className="minitabs" role="group" aria-label={`오늘과 ${mode.tagTab} 고르기`} onWheel={(e) => { e.currentTarget.scrollLeft += e.deltaY; }}>
        {[TODAY, ...tags].map((t) => <button key={t} aria-pressed={t === tab} onClick={(e) => {
          setPicked(t); setAdding(null); setFixing(null);
          e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
          try { localStorage.setItem(KEY, t); } catch { /* 다음에 오늘로 열린다 */ }
        }}>{t || "오늘"}</button>)}
      </div>
      <div className="minicard">
        <div className="minihead">
          <h2>{name}</h2><span aria-label={`${all.length}개 가운데 ${doneCount}개 끝냄`}>{doneCount} / {all.length}</span>
          <button aria-label="접어 두기" title="접어 두기" onClick={fold}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 12h9m-4-4 4 4-4 4M19 5v14" /></svg></button>
        </div>
        {groups.map((g, i) => (
          <section key={tab + g.key} aria-label={g.name || name}>
            {g.name && <h3 data-dot={i % 5}>{g.name}</h3>}
            <ul className="todos">
              {g.rows.map((r) => (
                <li key={r.id}>
                  {fixing === r.id
                    ? <Fix text={r.text} focus onCancel={() => setFixing(null)} onRemove={() => { setFixing(null); remove(r); }}
                        onSave={(text) => { setFixing(null); if (text !== r.text) rewrite(r, text); }} />
                    : <Check id={`mini-${r.id}`} text={r.text} checked={r.done} onChange={() => press(r)} open={false} onEdit={() => setFixing(r.id)}>{when(r)}</Check>}
                </li>
              ))}
            </ul>
            {adding === g.key
              ? <Add label={`${g.name || name} ${mode.todo}`} placeholder={`${mode.todo} 적기`} onAdd={(lines) => add(g, lines)} onClose={() => setAdding((now) => (now === g.key ? null : now))} />
              : <button className="addtask" aria-label={`${g.name || name}에 ${mode.todo} 적기`} onClick={() => setAdding(g.key)}><span aria-hidden="true">+</span>{mode.todo} 적기</button>}
          </section>
        ))}
      </div>
      {desk && <span className="grip-size" {...dragging("size")}><svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M20 8 8 20M20 15l-5 5" /></svg></span>}
    </div>
  );
}

const Tick = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="m8.5 12 2.5 2.5 4.5-5" /></svg>
);
