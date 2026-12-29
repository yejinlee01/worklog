import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Analysis from "./Analysis";
import Calendar from "./Calendar";
import { arriving, leaving, moveTodos, overdue } from "./carry";
import CalendarSync from "./CalendarSync";
import DayPanel from "./DayPanel";
import { desk } from "./desk";
import DueSoon from "./DueSoon";
import { entriesOf, keepToken, savedToken, sentMark, signature, type Calendars, type Link } from "./gcal";
import { dayTotal, findOpen, fmtDur, hm, isStale, monthStats, parseDate, shiftMonth, ymd, type Session } from "./model";
import { gapDays, lifetime, reachedDays, reachedHours, shiftDate, weekDates, weekOf } from "./habit";
import Goal from "./Goal";
import InstallApp from "./Install";
import Mini from "./Mini";
import ModeSwitch from "./ModeSwitch";
import { Grain } from "./Pencil";
import Sheet from "./Sheet";
import TagView from "./TagView";
import { allTags, baseTags, cleanTag, mergeOrder } from "./tags";
import Week from "./Week";
import type { Visit } from "./visits";
import Visitors from "./Visitors";
import Friends from "./Friends";
import FriendsNow from "./FriendsNow";
import { slotOf, useFriendships, usePublish, type Social } from "./social";
import { ModeProvider, WORK, WORKOUT, type Mode } from "./mode";
import type { OpenStore } from "./store";
import { fillDays } from "./repeat";
import { useRepeats } from "./useRepeats";
import { useWorklog } from "./useWorklog";

const wide = matchMedia("(min-width: 960px)");
const useWide = () =>
  useSyncExternalStore((cb) => { wide.addEventListener("change", cb); return () => wide.removeEventListener("change", cb); }, () => wide.matches);

const useNow = () => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return [now, setNow] as const;
};

/** 주소의 # 뒤로 화면을 구분해 새로고침해도 같은 화면이 열린다. */
const useView = () =>
  useSyncExternalStore((cb) => { addEventListener("hashchange", cb); return () => removeEventListener("hashchange", cb); },
    () => (location.hash === "#analysis" ? "analysis" : location.hash === "#tags" ? "tags" : location.hash === "#visitors" ? "visitors" : /^#(friends$|invite-)/.test(location.hash) ? "friends" : "calendar"));

export type Notify = (text: string, undo?: () => void) => void;

export default function App({ openStore, account, social, calendars, loadVisits }: {
  openStore: OpenStore;
  account?: { email: string; logout: () => void };
  social?: Social;
  calendars?: Calendars;
  /** 관리자에게만 전달된다. 서버 규칙도 관리자 외의 읽기를 막는다. */
  loadVisits?: (since: string) => Promise<Visit[]>;
}) {
  // 두 기록을 모두 열어 두어, 모드를 바꿔도 저장 중인 내용이 끊기지 않는다.
  const books = { work: useWorklog(openStore, "work"), workout: useWorklog(openStore, "workout") };
  const [mode, setMode] = useState<Mode>(() => {
    try { return localStorage.getItem("worklog.mode") === "workout" ? WORKOUT : WORK; } catch { return WORK; }
  });
  const { days, status, save, kind, update, retry, hidden, hideTag, order, orderTags, names, renameTag, projects, wants, notes, colors, saveTags, goal, saveGoal, settingsFailed } = books[mode.key];
  const [now, setNow] = useNow();
  const isWide = useWide();
  const friends = useFriendships(social);
  usePublish(social, "work", books.work.status === "ready" ? slotOf(books.work.days) : null);
  usePublish(social, "workout", books.workout.status === "ready" ? slotOf(books.workout.days) : null);
  const [link, setLink] = useState<Link | null | undefined>(undefined);
  useEffect(() => calendars?.watchLink(setLink), [calendars]);
  const requests = friends.list?.filter((f) => f.status === "pending" && !f.mine).length ?? 0;
  const today = ymd(now);
  const repeats = { work: useRepeats(books.work, today), workout: useRepeats(books.workout, today) };
  // 보고 있는 날짜 하나로 주간과 월간을 함께 정한다
  const [shown, setShown] = useState(today);
  const [span, setSpan] = useState<"week" | "month">(() => {
    try { return localStorage.getItem("worklog.span") === "week" ? "week" : "month"; } catch { return "month"; }
  });
  const [selected, setSelected] = useState(today);
  const [sheet, setSheet] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string; undo?: () => void } | null>(null);
  const hash = useView();
  const view = (hash === "visitors" && !loadVisits) || (hash === "friends" && !social) ? "calendar" : hash;
  const month = shown.slice(0, 7), week = weekOf(shown);
  const weekly = view === "calendar" && span === "week"; // 분석은 늘 월 단위
  const here = weekly ? week === weekOf(today) : month === today.slice(0, 7);
  const move = useCallback((by: number) => setShown((d) => {
    if (weekly) return shiftDate(d, by * 7);
    const m = shiftMonth(d.slice(0, 7), by), t = ymd(Date.now());
    return m === t.slice(0, 7) ? t : `${m}-01`;
  }), [weekly]);
  const changeSpan = (next: "week" | "month") => {
    setSpan(next);
    try { localStorage.setItem("worklog.span", next); } catch { /* 다음에 월간으로 열린다 */ }
  };
  const touch = useRef<{ x: number; y: number } | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const notify = useCallback<Notify>((text, undo) => setToast({ id: Date.now(), text, undo }), []);
  useEffect(() => { if (settingsFailed) notify("설정을 저장하지 못했어요. 인터넷 연결을 확인해 주세요."); }, [settingsFailed, notify]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    document.documentElement.dataset.mode = mode.key;
  }, [mode]);
  const switchMode = (next: Mode) => {
    setMode(next);
    setSelected(today);
    setToast(null); // 실행 취소가 다른 기록에 뜨지 않게 한다
    try { localStorage.setItem("worklog.mode", next.key); } catch { /* 다음에 작업으로 열린다 */ }
    if (view === "friends" || view === "visitors") location.hash = "#calendar";
  };

  const open = findOpen(days);
  const stale = !!open && isStale(open.session, now);
  const working = !!open && !stale;
  const ready = status === "ready";
  const sheetOpen = sheet && !isWide;

  const show = (date: string) => {
    opener.current = document.activeElement as HTMLElement | null;
    setSelected(date);
    setShown(date);
    setSheet(true);
  };
  const close = useCallback(() => { setSheet(false); requestAnimationFrame(() => opener.current?.focus()); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && sheetOpen) return close();
      if (sheetOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [sheetOpen, close, move]);

  /** 퇴근하면 못 끝낸 할 일을 다음날로 넘긴다. 운동 계획은 넘기지 않는다. */
  const carry = (date: string) => {
    const t = ymd(Date.now()), moves = mode.key === "work" ? leaving(days, date, t) : [];
    return { text: moves.length ? `못 끝낸 할 일 ${moves.length}개는 ${moves[0].to === t ? "오늘" : "내일"}로 넘겼어요` : "", undo: moveTodos(moves, update) };
  };

  // 날마다 한 번, 서버에서 받은 것이 확인되고 오늘의 반복까지 만들어진 뒤에 지난 할 일을 가져온다.
  const swept = useRef("");
  const { fresh, rules: workRules, days: workDays, update: updateWork } = books.work;
  const canSweep = fresh && workRules.every((r) => r.made >= today);
  useEffect(() => {
    if (!canSweep || swept.current === today) return;
    swept.current = today;
    const running = findOpen(workDays);
    const moves = overdue(workDays, today, running && !isStale(running.session, Date.now()) ? running.date : undefined);
    if (!moves.length) return;
    moveTodos(moves, updateWork);
    notify(`지난 날에 못 끝낸 할 일 ${moves.length}개를 오늘로 가져왔어요`);
  }, [canSweep, today, workDays, updateWork, notify]);

  // 구글 허가는 한 시간이면 끝난다. 브라우저는 누른 순간에만 창을 열어 주므로 출근·퇴근 버튼을 누를 때 다시 받는다.
  // 받고 나면 CalendarSync가 보낸다. 창을 닫거나 막혔으면 다음에 앱을 열 때까지 다시 묻지 않는다.
  const refused = useRef(false);
  const [, renewed] = useState(0);
  const renewCalendar = (adding: boolean) => {
    if (!calendars || !link?.on || refused.current || !navigator.onLine || savedToken(calendars.uid)) return;
    const unsent = signature(entriesOf({ work: books.work.days, workout: books.workout.days }, today)) !== sentMark(calendars.uid, link.id);
    if (!adding && !unsent) return;
    calendars.authorize().then((token) => { keepToken(calendars.uid, token); renewed((n) => n + 1); }, () => { refused.current = true; });
  };

  const checkIn = () => {
    renewCalendar(false);
    const t = Date.now();
    const date = ymd(t);
    const session: Session = { id: crypto.randomUUID(), in: t, out: null, inManual: false, outManual: false, ...(mode.staleHours !== WORK.staleHours && { stale: mode.staleHours * 3600e3 }) };
    setNow(t);
    update(date, (d) => ({ ...d, sessions: [...d.sessions, session] }));
    const giveBack = moveTodos(mode.key === "work" ? arriving(days, date) : [], update);
    setSelected(date);
    setShown(date);
    // 색연필 동그라미가 그려지는 오늘 칸을 보여 준다
    requestAnimationFrame(() => document.querySelector('.span-view [aria-current="date"]')?.scrollIntoView({
      block: isWide ? "nearest" : "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
    const before = lifetime(days, t).days;
    const extra = reachedDays(before, before + (days[date]?.sessions.length ? 0 : 1), mode);
    notify(`${hm(t)} ${mode.started}${extra && `. ${extra}`}`, () => {
      update(date, (d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== session.id) }));
      giveBack();
    });
  };

  const checkOut = () => {
    if (!open) return;
    const t = Date.now();
    renewCalendar(t - open.session.in >= 60_000); // 1분이 안 되면 보낼 것이 없다
    const { date, session } = open;
    const setOut = (out: number | null) =>
      update(date, (d) => ({ ...d, sessions: d.sessions.map((s) => (s.id === session.id ? { ...s, out, outManual: false } : s)) }));
    setNow(t);
    setOut(t);
    const carried = carry(date);
    show(date);
    const extra = reachedHours(days, t - session.in, t); // 작업 중인 시간도 누적에 들어 있다
    notify([`${hm(t)} ${mode.stopped}`, carried.text, extra].filter(Boolean).join(". "), () => { setOut(null); carried.undo(); close(); });
  };

  const dates = weekly ? weekDates(week).filter((d) => days[d]?.sessions.length) : [];
  const stats = weekly ? { count: dates.length, total: dates.reduce((n, d) => n + dayTotal(days[d], now), 0) } : monthStats(days, month, now);
  const [y, m] = month.split("-").map(Number);
  const md = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`;
  const plan = days[today]?.sessions.length ? "" : days[today]?.plan;
  const gap = ready ? gapDays(days, today, now) : 0;
  const todayTotal = dayTotal(days[today], now);
  const [gridFrom, gridTo] = weekly ? [week, shiftDate(week, 6)] : [`${month}-01`, shiftDate(`${shiftMonth(month, 1)}-01`, -1)];
  const doneOn = working ? open.date : today; // 자정을 넘겨 작업 중이면 출근한 날에 적는다
  const visible = [selected, doneOn];
  for (let d = gridFrom; d <= gridTo; d = shiftDate(d, 1)) visible.push(d);
  const filled = fillDays(days, books[mode.key].rules, visible, today);
  const reorder = (shown: string[]) => orderTags(mergeOrder(days, { tags: baseTags(mode, names) }, order, shown)).catch((e) => {
    notify("순서를 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요");
    throw e;
  });
  const tags = allTags(filled, { tags: baseTags(mode, names) }, hidden, order);
  /** 바꿀 수 없으면 까닭을 돌려준다. */
  const rename = (from: string, text: string) => {
    const to = cleanTag(text);
    if (!to) return "이름을 적어 주세요";
    if (to === from) return "";
    if (tags.includes(to)) return `‘${to}’은(는) 이미 있어요. 다른 이름을 적어 주세요`;
    notify(`‘${from}’ 이름을 ‘${to}’로 바꿨어요`, renameTag(from, to));
    return "";
  };
  /** 할 일을 담을 태그를 만든다. 만들 수 없으면 까닭을 돌려준다. */
  const addTag = (text: string) => {
    const name = cleanTag(text);
    if (!name) return "이름을 적어 주세요";
    if (tags.includes(name)) return `‘${name}’은(는) 이미 있어요. 다른 이름을 적어 주세요`;
    if (hidden.includes(name)) hideTag(name, false).catch(() => notify("만들지 못했어요. 잠시 뒤 다시 시도해 주세요"));
    reorder([...tags, name]).catch(() => {});
    return "";
  };
  const removeTag = (tag: string) => {
    const hide = (on: boolean) => hideTag(tag, on).catch(() => notify("바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요"));
    void hide(true);
    notify(`‘${tag}’ 지웠어요. 붙인 기록은 남아요`, () => void hide(false));
  };
  const panel = (
    <DayPanel key={mode.key + selected} date={selected} days={filled} now={now} disabled={!ready} save={save} synced={!!link?.on}
      repeats={repeats[mode.key]} hidden={hidden} hideTag={hideTag} tags={tags} reorder={reorder} rename={rename} projects={projects} carry={carry} update={repeats[mode.key].update} notify={notify} retry={retry} onClose={isWide ? undefined : close} />
  );
  const message = (
    <div className="toast" role="status">
      {toast && (
        <div key={toast.id}>
          {toast.text}
          {toast.undo && <button onClick={() => { toast.undo!(); setToast(null); }}>실행 취소</button>}
        </div>
      )}
    </div>
  );

  if (desk) return <ModeProvider value={mode}>{ready ? <><Mini key={mode.key} days={filled} date={doneOn} tags={tags} projects={projects} wants={wants} notes={notes} colors={colors} addTag={addTag} removeTag={removeTag} rename={rename} update={repeats[mode.key].update} saveTags={saveTags} notify={notify} />{message}</> : <p className="gate deskgate" role="status">{status === "error" ? <>기록을 불러오지 못했어요 <button onClick={retry}>다시 시도</button></> : "불러오는 중이에요"}</p>}</ModeProvider>;

  return (
    <ModeProvider value={mode}>
      <div className="app" inert={sheetOpen}>
        <main>
          <Grain />
          <header>
            <h1>{mode.title}</h1>
            <ModeSwitch mode={mode} onChange={switchMode} live={[WORK, WORKOUT].filter((m) => {
              const running = findOpen(books[m.key].days);
              return !!running && !isStale(running.session, now);
            })} />
            <nav className="tabs" aria-label="화면">
              <a href="#calendar" aria-current={view === "calendar" ? "page" : undefined}>캘린더</a>
              <a href="#analysis" aria-current={view === "analysis" ? "page" : undefined}>분석</a>
              <a href="#tags" aria-current={view === "tags" ? "page" : undefined}>{mode.tagTab}</a>
              {social && (
                <a href="#friends" aria-current={view === "friends" ? "page" : undefined}>
                  친구{requests > 0 && <span className="badge" aria-label={`받은 신청 ${requests}개`}>{requests}</span>}
                </a>
              )}
              {loadVisits && <a href="#visitors" aria-current={view === "visitors" ? "page" : undefined}>방문자</a>}
            </nav>
          </header>

          {status === "error" && (
            <p className="notice" role="alert">기록을 불러오지 못했어요. <button className="text" onClick={retry}>다시 시도</button></p>
          )}

          {view === "calendar" && social && friends.list && <FriendsNow social={social} list={friends.list} now={now} />}

          {(view === "calendar" || view === "analysis") && <div className="mast"><nav className="months" aria-label={weekly ? "주 이동" : "월 이동"}>
            <strong aria-live="polite" className={weekly ? "range" : undefined}>{weekly ? `${md(week)} – ${md(weekDates(week)[6])}` : `${y}년 ${m}월`}</strong>
            {!here && (
              <button className="text back" onClick={() => { setShown(today); setSelected(today); }}>오늘로</button>
            )}
            <button className="icon" aria-label={weekly ? "이전 주" : "이전 달"} onClick={() => move(-1)}><Arrow /></button>
            <button className="icon next" aria-label={weekly ? "다음 주" : "다음 달"} onClick={() => move(1)}><Arrow /></button>
          </nav>
          {view === "calendar" && <div className="sub"><p className="summary" aria-busy={status === "loading"}>
              {ready && <>{mode.count} <b>{stats.count}일</b> · <b>{fmtDur(stats.total)}</b></>}
            </p>
            <div className="seg" role="group" aria-label="캘린더 보기">
              <button aria-pressed={weekly} onClick={() => changeSpan("week")}>주간</button>
              <button aria-pressed={!weekly} onClick={() => changeSpan("month")}>월간</button>
            </div></div>}
          {view === "calendar" && ready && <Goal key={mode.key} days={days} now={now} today={today} goal={goal} onSave={saveGoal} />}
          </div>}

          {view === "visitors" ? <Visitors now={now} load={loadVisits!} /> : view === "friends" ? <Friends social={social!} friends={friends} now={now} notify={notify} /> : view === "tags" ? ready && <TagView key={mode.key} days={days} tags={tags} projects={projects} wants={wants} notes={notes} addTag={addTag} saveTags={saveTags} doneOn={doneOn} order={order} reorder={reorder} rename={rename} today={today} save={save} onSelect={show} update={update} notify={notify} retry={retry} /> : view === "analysis" ? ready && <Analysis key={mode.key + month} month={month} days={days} now={now} /> : <div className="span-view"
            onTouchStart={(e) => { touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }}
            onTouchEnd={(e) => {
              if (!touch.current) return;
              const dx = e.changedTouches[0].clientX - touch.current.x, dy = e.changedTouches[0].clientY - touch.current.y;
              touch.current = null;
              if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
            }}>
            {weekly
              ? <Week week={week} days={filled} now={now} today={today} selected={isWide || sheet ? selected : null} onSelect={show} />
              : <Calendar month={month} days={filled} now={now} today={today} selected={isWide || sheet ? selected : null} onSelect={show} />}
          </div>}
          {view === "calendar" && ready && <DueSoon days={days} today={today} onSelect={show} />}
          <InstallApp />
          {ready && kind === "local" && <p className="account">지금은 이 기기에만 저장돼요.</p>}
          {calendars && books.work.status === "ready" && books.workout.status === "ready" &&
            <CalendarSync calendars={calendars} link={link} books={{ work: books.work.days, workout: books.workout.days }} today={today} notify={notify} />}
          {account && <p className="account">{account.email}<button className="text" onClick={account.logout}>로그아웃</button></p>}
        </main>

        <section className={`punch${working ? " on" : ""}`} aria-label={mode.punch}>
          <p>
            {status === "loading" ? "기록을 불러오는 중이에요"
              : stale ? `${parseDate(open.date).getMonth() + 1}월 ${parseDate(open.date).getDate()}일 ${mode.out} 시간이 비어 있어요`
              : working ? <>{hm(open.session.in)} {mode.in}<b>{fmtDur(now - open.session.in)}째</b></>
              : todayTotal > 0 ? <>{mode.today}<b>{fmtDur(todayTotal)}</b></>
              : plan ? <>오늘 {mode.planned}<b>{plan}</b></>
              : gap >= 4 ? <>{gap}일 만이에요. 쌓아 둔 {fmtDur(Math.floor(lifetime(days, now).ms / 60e3 / (mode.key === "work" ? 60 : 1)) * (mode.key === "work" ? 3600e3 : 60e3))}은 그대로예요</>
              : <>지금<b>{hm(now)}</b></>}
          </p>
          {stale
            ? <button onClick={() => show(open.date)}>{mode.out} 시간 입력하기</button>
            : <button disabled={!ready} onClick={working ? checkOut : checkIn}>
                {working ? mode.stop : days[today]?.sessions.length ? mode.again : mode.start}
              </button>}
        </section>

        {isWide && <aside>{panel}</aside>}
      </div>

      {sheetOpen && <Sheet label="하루 기록" onClose={close}>{panel}</Sheet>}

      {message}
    </ModeProvider>
  );
}

const Arrow = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
);
