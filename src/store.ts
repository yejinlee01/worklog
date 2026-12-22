import type { Mode } from "./mode";
import { emptyDay, type Day, type Days } from "./model";

/** 저장소 교체 지점. 정식 버전은 firebase.ts의 userStore를 쓴다. */
export interface Store {
  kind: "local" | "cloud";
  subscribe(onDays: (d: Days) => void, onError: () => void): () => void;
  save(day: Day): Promise<void>;
  /** 고르는 목록에서 지운 태그. 기본 태그도 지울 수 있다. */
  watchHidden(cb: (tags: string[]) => void): () => void;
  setHidden(tag: string, hidden: boolean): Promise<void>;
}

/** 지운 태그를 이 기기에 저장한다. */
const localHidden = (mode: Mode["key"]): Pick<Store, "watchHidden" | "setHidden"> => {
  const key = `worklog.hidden-tags.${mode}`;
  const read = (): string[] => { try { return JSON.parse(localStorage.getItem(key) ?? "[]"); } catch { return []; } };
  let tell = (_: string[]) => {};
  return {
    watchHidden(cb) { tell = cb; cb(read()); return () => { tell = () => {}; }; },
    async setHidden(tag, hidden) {
      const next = [...read().filter((t) => t !== tag), ...(hidden ? [tag] : [])];
      localStorage.setItem(key, JSON.stringify(next));
      tell(next);
    },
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
  ...localHidden(mode),
  kind: "local",
  subscribe(onDays, onError) {
    const read = () => {
      try { onDays(readLocal(KEY)); } catch { onError(); }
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
  ...localHidden(mode),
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
      onDays(days);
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
