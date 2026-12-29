import { useCallback, useEffect, useRef, useState } from "react";
import { emptyDay, type Day, type Days } from "./model";
import { WORK, WORKOUT, type Mode } from "./mode";
import type { Rule } from "./repeat";
import { noSettings, type OpenStore, type Store } from "./store";
import { planRename, type TagChange } from "./tags";

export type SaveState = "idle" | "saving" | "error";
export type Worklog = ReturnType<typeof useWorklog>;

export function useWorklog(openStore: OpenStore, mode: Mode["key"]) {
  const [days, setDays] = useState<Days>({});
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [save, setSave] = useState<SaveState>("idle");
  const [kind, setKind] = useState<Store["kind"]>("cloud");
  const [settings, setSettings] = useState(noSettings);
  const [server, setServer] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef<Days>({});
  const store = useRef<Store | null>(null);
  const dirty = useRef(new Set<string>());
  const busy = useRef(new Set<string>());

  useEffect(() => {
    let off = () => {}, offSettings = () => {};
    let dead = false;
    let loaded = false;
    setStatus("loading");
    const fail = () => { if (!dead && !loaded) setStatus("error"); };
    const timer = setTimeout(fail, 15_000);
    openStore(mode).then((s) => {
      if (dead) return;
      store.current = s;
      setKind(s.kind);
      offSettings = s.watchSettings((v) => { if (!dead) setSettings((old) => (JSON.stringify(old) === JSON.stringify(v) ? old : v)); });
      off = s.subscribe((remote, fresh) => {
        if (dead) return;
        clearTimeout(timer);
        loaded = true;
        const merged = { ...remote };
        // 아직 저장이 끝나지 않은 날은 화면의 내용을 지킨다.
        for (const d of [...dirty.current, ...busy.current])
          if (latest.current[d]) merged[d] = latest.current[d];
        latest.current = merged;
        setDays(merged);
        setServer(fresh);
        setStatus("ready");
      }, fail);
    }).catch(fail);
    return () => { dead = true; clearTimeout(timer); off(); offSettings(); };
  }, [attempt, openStore, mode]);

  /** 날짜마다 한 번에 하나씩만 저장하고, 저장 중에 바뀌면 끝난 뒤 최신본을 다시 저장한다. */
  const flush = useCallback(async (date: string) => {
    if (busy.current.has(date) || !store.current) return;
    busy.current.add(date);
    setSave("saving");
    try {
      while (dirty.current.has(date)) {
        dirty.current.delete(date);
        await store.current.save(latest.current[date]);
      }
    } catch {
      dirty.current.add(date);
    }
    busy.current.delete(date);
    setSave(busy.current.size ? "saving" : dirty.current.size ? "error" : "idle");
  }, []);

  const update = useCallback((date: string, fn: (d: Day) => Day) => {
    const next = fn(latest.current[date] ?? emptyDay(date));
    latest.current = { ...latest.current, [date]: next };
    setDays(latest.current);
    dirty.current.add(date);
    void flush(date);
  }, [flush]);

  const retry = useCallback(() => {
    if (status === "error") setAttempt((n) => n + 1);
    else dirty.current.forEach((d) => void flush(d));
  }, [status, flush]);

  /** 태그를 고르는 목록에서 지우거나 되살린다. */
  const hideTag = useCallback((tag: string, hide: boolean) => store.current?.setHidden(tag, hide) ?? Promise.reject(new Error("closed")), []);

  const orderTags = useCallback((tags: string[]) => store.current?.setOrder(tags) ?? Promise.reject(new Error("closed")), []);

  /** 태그 이름을 바꾸고 되돌리기를 돌려준다. */
  const renameTag = (from: string, to: string) => {
    const { prev, next, dates, rename, restore } = planRename(latest.current, mode === "work" ? WORK : WORKOUT, settings, from, to);
    const apply = (change: TagChange, fn: (d: Day) => Day) => {
      if (Object.keys(change).length) store.current?.changeTags(change).catch(() => setSettingsFailed((n) => n + 1));
      dates.forEach((d) => update(d, fn));
    };
    apply(next, rename);
    return () => apply(prev, restore);
  };

  const [settingsFailed, setSettingsFailed] = useState(0);
  /** 프로젝트와 날짜 없는 할 일을 바꾼다. */
  const saveTags = useCallback((change: TagChange) => { store.current?.changeTags(change).catch(() => setSettingsFailed((n) => n + 1)); }, []);
  const saveGoal = useCallback((hours: number) => { store.current?.setGoal(hours).catch(() => setSettingsFailed((n) => n + 1)); }, []);
  const saveRule = useCallback((id: string, rule: Rule | null) => { store.current?.setRule(id, rule).catch(() => setSettingsFailed((n) => n + 1)); }, []);

  return { days, status, save, kind, update, retry, hideTag, orderTags, renameTag, saveTags, saveGoal, saveRule, settingsFailed,
    hidden: settings.hidden, order: settings.order, names: settings.names, goal: settings.goal, rules: settings.rules, projects: settings.projects, wants: settings.wants, notes: settings.notes, colors: settings.colors, fresh: settings.fresh && server && status === "ready" };
}
