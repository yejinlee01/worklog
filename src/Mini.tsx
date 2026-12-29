import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { Notify } from "./App";
import Check from "./Check";
import { desk, SETUP, type Dock } from "./desk";
import { dday } from "./due";
import { finisher } from "./finish";
import Fix from "./Fix";
import { useMode } from "./mode";
import { toggleTodo, type Day, type Days, type Todo } from "./model";
import NewTab from "./NewTab";
import NoteText, { NoteIcon } from "./Note";
import { byAge, tagKey, waiting, type Colors, type Note, type Paper, type Project, type Want } from "./projects";
import TabMenu from "./TabMenu";
import type { Rename } from "./TagOrder";
import { Add } from "./TagView";
import { cleanTag, tagsOf, type TagChange } from "./tags";

const CLOSE = 150; // style.css의 닫히는 시간과 같다
/** 접으면 붙을 쪽. desktop/main.cjs의 fold와 같은 기준이다. */
const nearSide = () => {
  const { availLeft = 0, availWidth } = screen as Screen & { availLeft?: number };
  return screenX + innerWidth / 2 < availLeft + availWidth / 2 ? "left" as const : "right" as const;
};
const frame = () => new Promise<void>((done) => { const id = setTimeout(done, 80); requestAnimationFrame(() => { clearTimeout(id); done(); }); });
/** 창 크기가 정말 바뀔 때까지 기다린다. 그 전에 그리면 옛 그림이 엉뚱한 자리에 비친다. */
const sized = async (small: boolean) => { for (let i = 0; i < 12 && innerHeight < 110 !== small; i++) await frame(); await frame(); };
const KEY = "worklog.mini", HIDE = "worklog.mini.hide", CLOSED = "worklog.mini.closed", TODAY = "";
/** date가 없으면 아직 날짜 없이 태그에 적어 둔 할 일이다. */
type Row = { id: string; text: string; done: boolean; date?: string; todo?: Todo; want?: Want };
type Group = { key: string; name: string; rows: Row[]; tag?: string; project?: string };

/** 바탕화면 위젯 프로그램(desktop/)에 뜨는 화면. 탭은 오늘과 태그와 메모, 태그 안의 묶음은 태그나 프로젝트다. 끝낸 일은 그날 동안 제자리에 남는다. */
export default function Mini({ days, date, tags, projects, wants, notes, colors, addTag, removeTag, rename, update, saveTags, notify }: {
  days: Days; /** 오늘. 자정을 넘겨 작업 중이면 출근한 날이다. */ date: string; tags: string[]; projects: Project[]; wants: Want[]; notes: Note[]; colors: Colors;
  /** 만들 수 없으면 까닭을 돌려준다 */ addTag: (name: string) => string; removeTag: (tag: string) => void; rename: Rename;
  update: (date: string, fn: (d: Day) => Day) => void; saveTags: (change: TagChange) => void; notify: Notify;
}) {
  const mode = useMode();
  const [picked, setPicked] = useState(() => { try { return localStorage.getItem(KEY) ?? TODAY; } catch { return TODAY; } });
  const [adding, setAdding] = useState<string | null>(null); // 적고 있는 묶음
  const [fixing, setFixing] = useState<string | null>(null); // 고치고 있는 할 일
  const [folded, setFolded] = useState(false);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [peek, setPeek] = useState(false); // 마우스를 올려 잠깐 펼쳤다
  /** 보이지 않는 까닭. blank: 창 크기를 바꾸는 중, closing: 사라지는 중 */
  const [away, setAway] = useState<"blank" | "closing" | null>(null);
  const [making, setMaking] = useState(false); // 새 탭을 만드는 중
  const [menu, setMenu] = useState(false);
  const [hiding, setHiding] = useState(() => { try { return !!localStorage.getItem(HIDE); } catch { return false; } }); // 끝낸 일을 숨긴다
  const [closed, setClosed] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(CLOSED) ?? "[]"); } catch { return []; } }); // 이 위젯에서 닫은 탭. 안의 것은 그대로 있다
  const [fresh, setFresh] = useState(""); // 방금 만든 메모. 바로 적을 수 있게 한다
  const seen = useRef(new Map<string, number>()); // 처음 보인 차례. 체크해도 자리가 바뀌지 않게 한다
  const [side, setSide] = useState<"left" | "right">("right"); // 위젯 프로그램에서 붙은 가장자리
  const [dock, setDock] = useState<Dock>({ near: null, side: null });
  const bookmark = useRef<HTMLButtonElement>(null);
  const tucked = useRef(false); // 책갈피로 접혀 있다. folded와 같지만 신호를 받는 순간 바로 안다
  const timer = useRef(0);
  const turn = useRef(0); // 여닫는 차례. 도중에 새로 여닫으면 앞의 것은 그만둔다
  const stay = useRef(() => { if (!timer.current) return; clearTimeout(timer.current); timer.current = 0; setAway(null); }).current;
  /** 붙어 있는 자리로 줄어들며 사라진 뒤에 창을 책갈피 크기로 줄인다. 신호가 겹쳐 와도 한 번만 한다. */
  const tuck = useRef(() => {
    if (tucked.current || timer.current) return;
    turn.current++;
    setSide(nearSide());
    setAway("closing");
    timer.current = window.setTimeout(() => {
      timer.current = 0;
      tucked.current = true;
      setAway("blank"); setPeek(false); setMenu(false); setMaking(false); setFolded(true);
    }, CLOSE);
  }).current;
  /** 화면을 비우고, 창을 키우고, 그다음에 나타난다. */
  const untuck = useRef(async (grow: () => void) => {
    if (!tucked.current) return;
    tucked.current = false;
    const mine = ++turn.current;
    setSide(nearSide());
    setAway("blank");
    setFolded(false);
    await frame(); await frame();
    grow();
    await sized(false);
    if (mine === turn.current) setAway(null);
  }).current;
  useEffect(() => {
    void desk?.state().then((s) => { tucked.current = s.folded; setSide(s.side); setFolded(s.folded); });
    desk?.onSide?.(setSide);
    desk?.onDock?.(setDock);
    desk?.onHover?.((what) => {
      if (what === "pin") { stay(); return setPeek(false); }
      if (what === "open") {
        if (drag.current) return; // 책갈피를 끌려고 누르고 있다
        if (tucked.current) setPeek(true);
        return void untuck(() => desk?.peek?.());
      }
      // 글을 적는 중이면 마우스가 벗어나도 접지 않는다. 다른 창을 누르면 접힌다
      if (document.hasFocus() && document.activeElement?.matches("textarea, input:not([type=checkbox])")) return;
      tuck();
    });
    return () => clearTimeout(timer.current);
  }, []);
  // 마우스를 떼서 닫히던 중에 다시 올리면 그대로 둔다
  useEffect(() => {
    if (away !== "closing" || !peek) return;
    addEventListener("pointermove", stay);
    return () => removeEventListener("pointermove", stay);
  }, [away, peek]);

  const { finish, toggle } = finisher({ wants, doneOn: date, update, saveTags });
  const keyOf = (t: string) => (notes.some((n) => n.id === t) ? t : tagKey(t));
  const nameOf = (t: string) => notes.find((n) => n.id === t)?.name ?? (t || "오늘");
  const tabs = [...tags, ...byAge(notes).map((n) => n.id)], shut = tabs.filter((t) => closed.includes(keyOf(t)));
  const now = tabs.includes(picked) && !shut.includes(picked) ? picked : TODAY;
  const memo = notes.find((n) => n.id === now);
  const tab = now;
  const colorKey = memo ? memo.id : tab ? tagKey(tab) : "today", paper = colors[colorKey] ?? "white";
  const keep = (list: string[]) => {
    setClosed(list);
    try { localStorage.setItem(CLOSED, JSON.stringify(list)); } catch { /* 다음에 다시 보인다 */ }
  };
  const go = (next: string) => {
    if (closed.includes(keyOf(next))) keep(closed.filter((k) => k !== keyOf(next)));
    setPicked(next); setAdding(null); setFixing(null); setMaking(false); setMenu(false);
    try { localStorage.setItem(KEY, next); } catch { /* 다음에 오늘로 열린다 */ }
  };
  const shutTab = (t: string) => {
    const before = closed, key = keyOf(t);
    go(TODAY);
    keep([...before.filter((k) => k !== key), key]);
    notify(`‘${nameOf(t)}’ 탭을 닫았어요. +에서 다시 열 수 있어요`, () => { keep(before); setPicked(t); });
  };
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => { bar.current?.querySelector('[aria-pressed="true"]')?.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [tab, tabs.length, folded]);
  const saveNote = (n: Note) => saveTags({ notes: { [n.id]: n } });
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
  } else if (!memo) {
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

  /** 위젯 프로그램에서 끌어서 크기나 자리를 바꾼다. */
  const dragging = (kind: "size" | "slide") => ({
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
      desk?.drag(kind, dx, dy, !d.moved);
      d.moved = true;
    },
    onPointerUp: () => { const d = drag.current; drag.current = null; if (kind === "slide" && d && !d.moved) unfold(); },
    onPointerCancel: () => { drag.current = null; },
  });
  const unfold = () => {
    setPeek(false);
    if (tucked.current) void untuck(() => void desk?.unfold()); else void desk?.unfold();
  };

  const name = nameOf(tab);
  useLayoutEffect(() => { if (folded && bookmark.current) void desk?.fold(bookmark.current.offsetWidth + 12).then(async (to) => {
    const mine = turn.current;
    setSide(to);
    await sized(true);
    if (mine === turn.current && tucked.current) setAway(null);
  }); }, [folded, name, !!memo, all.length - doneCount]);
  if (folded)
    return <button className="bookmark" ref={bookmark} data-away={away ?? undefined} data-paper={paper} data-side={side} {...dragging("slide")} onClick={(e) => { if (!e.detail) unfold(); }} aria-label={memo ? `${name} 펼치기` : `${name} 펼치기, 남은 ${mode.todo} ${all.length - doneCount}개`}>{memo ? <NoteIcon /> : <Tick />}<b>{name}</b>{!memo && <span>+{all.length - doneCount}</span>}</button>;
  return (
    <div className="mini" data-paper={making ? "white" : paper} data-near={dock.near ?? undefined} data-dock={dock.side ?? undefined} data-side={side} data-away={away ?? undefined}>
      {dock.near && <span className="magnet" aria-hidden="true" />}
      <div className="minibar">
      <div className="minitabs" ref={bar} role="group" aria-label={`오늘과 ${mode.tagTab} 고르기`} onWheel={(e) => { e.currentTarget.scrollLeft += e.deltaY; }}>
        {[TODAY, ...tabs.filter((t) => !shut.includes(t))].map((t) => (
          <span key={t}>
            <button aria-pressed={!making && t === tab} onClick={() => go(t)}>{t !== TODAY && keyOf(t) === t && <NoteIcon />}{nameOf(t)}</button>
            {!making && t === tab && t !== TODAY && <button className="shut" aria-label={`${name} 탭 닫기`} title="탭 닫기" onClick={() => shutTab(t)}><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /></svg></button>}
          </span>
        ))}
      </div>
        <button className="plus" aria-label={`${mode.tagTab}나 메모 만들기`} title="새로 만들기" aria-pressed={making} onClick={() => { setMenu(false); setMaking(!making); }}>+</button>
      </div>
      {making ? (
        <div className="minicard">
          <NewTab onClose={() => setMaking(false)} onTag={(text) => { const error = shut.includes(cleanTag(text)) ? "" : addTag(text); if (!error) go(cleanTag(text)); return error; }}
            onNote={(title) => { const n: Note = { id: crypto.randomUUID(), name: title, text: "", at: Date.now() }; saveNote(n); setFresh(n.id); go(n.id); }} />
          {shut.length > 0 && <section aria-label="닫은 탭"><h2>닫은 탭 열기</h2><div className="tags">{shut.map((t) => <button key={t} onClick={() => go(t)}>{nameOf(t)}</button>)}</div></section>}
        </div>
      ) : <div className={memo ? "minicard memo" : "minicard"}>
        <div className="minihead">
          <h2>{name}</h2>{!memo && <span aria-label={`${all.length}개 가운데 ${doneCount}개 끝냄`}>{doneCount} / {all.length}</span>}
          <button aria-label={`${name} 설정`} title="색과 이름 바꾸기" aria-expanded={menu} onClick={() => setMenu(!menu)}><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg></button>
          {peek ? <button aria-label="펼쳐 두기" title="펼쳐 두기" onClick={unfold}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7" /></svg></button>
          : <button aria-label="접어 두기" title="접어 두기" onClick={tuck}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 12h9m-4-4 4 4-4 4M19 5v14" /></svg></button>}
        </div>
        {desk && !desk.version && <p className="renew">새 위젯 프로그램이 나왔어요. <a href={SETUP} target="_blank" rel="noreferrer">받아서 설치하기</a></p>}
        {menu && <TabMenu key={tab} name={name} paper={paper} onClose={() => setMenu(false)} onPaper={(p: Paper) => saveTags({ colors: { [colorKey]: p === "white" ? null : p } })}
          {...(memo ? {
            onRename: (text) => { if (!text.trim()) return "이름을 적어 주세요"; saveNote({ ...memo, name: text.trim() }); return ""; },
            onRemove: () => { saveTags({ notes: { [memo.id]: null } }); go(TODAY); notify(`‘${memo.name}’ 메모를 지웠어요`, () => { saveNote(memo); go(memo.id); }); },
          } : {
            hiding, onHiding: () => { setHiding(!hiding); setMenu(false); try { if (hiding) localStorage.removeItem(HIDE); else localStorage.setItem(HIDE, "1"); } catch { /* 이번에만 숨긴다 */ } },
            ...(tab && { onRename: (text: string) => { const error = rename(tab, text); if (!error) go(cleanTag(text)); return error; }, onRemove: () => { removeTag(tab); go(TODAY); } }),
          })} />}
        {memo && <NoteText key={memo.id} note={memo} focus={fresh === memo.id} onSave={(text) => saveNote({ ...memo, text })} />}
        {groups.map((g, i) => (
          <section key={tab + g.key} aria-label={g.name || name}>
            {g.name && <h3 data-dot={i % 5}>{g.name}</h3>}
            <ul className="todos">
              {g.rows.filter((r) => !hiding || !r.done).map((r) => (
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
      </div>}
      <span className="grip-size" {...dragging("size")}><svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M20 8 8 20M20 15l-5 5" /></svg></span>
    </div>
  );
}

const Tick = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="m8.5 12 2.5 2.5 4.5-5" /></svg>
);
