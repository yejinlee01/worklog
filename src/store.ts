import type { Mode } from "./mode";
import { emptyDay, type Day, type Days } from "./model";
import { patch, type Colors, type Note, type Project, type Want } from "./projects";
import type { Rule } from "./repeat";
import type { Names, TagChange } from "./tags";

export type Settings = {
  /** 고르는 목록에서 지운 태그. 기본 태그도 지울 수 있다. */
  hidden: string[];
  /** 직접 정한 태그 순서. 정한 적이 없으면 빈 배열 */
  order: string[];
  /** 이름을 바꾼 기본 태그 */
  names: Names;
  /** 주간 목표 시간. 없으면 0 */
  goal: number;
  rules: Rule[];
  projects: Project[];
  /** 태그 화면에서 날짜 없이 적은 할 일 */
  wants: Want[];
  notes: Note[];
  colors: Colors;
  /** 서버에서 확인한 내용인지. 기기에 남은 예전 내용이면 false */
  fresh: boolean;
};
export const noSettings: Settings = { hidden: [], order: [], names: {}, goal: 0, rules: [], projects: [], wants: [], notes: [], colors: {}, fresh: false };

/** 저장소 교체 지점. 정식 버전은 firebase.ts의 userStore를 쓴다. */
export interface Store {
  kind: "local" | "cloud";
  subscribe(onDays: (d: Days, fresh: boolean) => void, onError: () => void): () => void;
  save(day: Day): Promise<void>;
  watchSettings(cb: (s: Settings) => void): () => void;
  setHidden(tag: string, hidden: boolean): Promise<void>;
  setOrder(tags: string[]): Promise<void>;
  changeTags(change: TagChange): Promise<void>;
  setGoal(hours: number): Promise<void>;
  setRule(id: string, rule: Rule | null): Promise<void>;
}

/** 태그, 목표, 반복 설정을 이 기기에 저장한다. */
const localSettings = (mode: Mode["key"]): Pick<Store, "watchSettings" | "setHidden" | "setOrder" | "changeTags" | "setGoal" | "setRule"> => {
  const key = `worklog.settings.${mode}`;
  const read = (): Settings => { try { return { ...noSettings, ...JSON.parse(localStorage.getItem(key) ?? "{}"), fresh: true }; } catch { return { ...noSettings, fresh: true }; } };
  let tell = (_: Settings) => {};
  const change = async (fn: (s: Settings) => Partial<Settings>) => {
    const old = read(), next = { ...old, ...fn(old) };
    localStorage.setItem(key, JSON.stringify(next));
    tell(next);
  };
  return {
    watchSettings(cb) { tell = cb; cb(read()); return () => { tell = () => {}; }; },
    setHidden: (tag, on) => change((s) => ({ hidden: [...s.hidden.filter((t) => t !== tag), ...(on ? [tag] : [])] })),
    setOrder: (order) => change(() => ({ order })),
    changeTags: ({ names, rules, projects, wants, notes, colors, ...lists }) => change((s) => ({
      ...lists, names: { ...s.names, ...names }, rules: s.rules.map((r) => rules?.find((x) => x.id === r.id) ?? r),
      projects: patch(s.projects, projects), wants: patch(s.wants, wants), notes: patch(s.notes, notes),
      colors: Object.fromEntries(Object.entries({ ...s.colors, ...colors }).filter((x): x is [string, string] => x[1] !== null)),
    })),
    setGoal: (goal) => change(() => ({ goal })),
    setRule: (id, rule) => change((s) => ({ rules: [...s.rules.filter((r) => r.id !== id), ...(rule ? [rule] : [])] })),
  };
};

export type OpenStore = (mode: Mode["key"]) => Promise<Store>;

/** 예전 형식의 메모와 링크는 이미 한 일로 옮겨 잃어버리지 않게 한다. */
export const clean = ({ note, links, ...d }: Partial<Day> & { date: string; note?: string; links?: string[] }): Day => {
  const old = [...(note ?? "").split("\n"), ...(links ?? [])].map((t) => t.trim()).filter(Boolean);
  const day = { ...emptyDay(d.date), ...d };
  return old.length ? { ...day, todos: [...day.todos, ...old.map((text, i) => ({ id: `old-${i}`, text, done: true }))] } : day;
};

const readLocal = (KEY: string): Days => {
  const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Days;
  return Object.fromEntries(Object.values(raw).map((d) => [d.date, clean(d)]));
};

const localStore = (KEY: string, mode: Mode["key"]): Store => ({
  ...localSettings(mode),
  kind: "local",
  subscribe(onDays, onError) {
    const read = () => {
      try { onDays(readLocal(KEY), true); } catch { onError(); }
    };
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) read(); };
    read();
    addEventListener("storage", onStorage);
    return () => removeEventListener("storage", onStorage);
  },
  async save(day) {
    localStorage.setItem(KEY, JSON.stringify({ ...readLocal(KEY), [day.date]: day }));
  },
});

/* 미리보기 링크에서만 쓰는 저장소 (claude.ai 계정별 비공개 데이터) */
type Snap = { docs: { data(): unknown }[]; metadata?: { fromCache?: boolean } };
type ClaudeDb = {
  collection(p: string): { onSnapshot(ok: (s: Snap) => void, err: (e: unknown) => void): () => void };
  doc(p: string): { set(v: unknown): Promise<unknown> };
};
type ClaudeHost = { use(name: string): Promise<unknown> };

const claudeStore = (db: ClaudeDb, path: string, mode: Mode["key"]): Store => ({
  ...localSettings(mode),
  kind: "cloud",
  subscribe(onDays, onError) {
    return db.collection(path).onSnapshot((snap) => {
      // 캐시만 보고 "기록 없음"으로 판단하면 덮어쓸 위험이 있어 서버 응답을 기다린다.
      if (snap.metadata?.fromCache) return;
      const days: Days = {};
      for (const doc of snap.docs) {
        const d = clean(structuredClone(doc.data()) as Day);
        if (d.date) days[d.date] = d;
      }
      onDays(days, true);
    }, onError);
  },
  async save(day) { await db.doc(`${path}/${day.date}`).set(structuredClone(day)); },
});

export const openStore: OpenStore = async (mode) => {
  const local = () => mode === "work" ? localStore("worklog.days.v1", mode) : localStore("worklog.workouts.v1", mode);
  const host = (window as unknown as { claude?: ClaudeHost }).claude;
  if (!host?.use) return local();
  const db = (await host.use("db")) as ClaudeDb | null;
  if (!db) return local();
  return claudeStore(db, mode === "work" ? "days" : "workouts", mode);
};
