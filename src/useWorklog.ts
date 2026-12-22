import { useCallback, useEffect, useRef, useState } from "react";
import { emptyDay, type Day, type Days } from "./model";
import type { Mode } from "./mode";
import type { OpenStore, Store } from "./store";

export type SaveState = "idle" | "saving" | "error";

export function useWorklog(openStore: OpenStore, mode: Mode["key"]) {
  const [days, setDays] = useState<Days>({});
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [save, setSave] = useState<SaveState>("idle");
  const [kind, setKind] = useState<Store["kind"]>("cloud");
  const [hidden, setHidden] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef<Days>({});
  const store = useRef<Store | null>(null);
  const dirty = useRef(new Set<string>());
  const busy = useRef(new Set<string>());

  useEffect(() => {
    let off = () => {}, offHidden = () => {};
    let dead = false;
    let loaded = false;
    setStatus("loading");
    const fail = () => { if (!dead && !loaded) setStatus("error"); };
    const timer = setTimeout(fail, 15_000);
    openStore(mode).then((s) => {
      if (dead) return;
      store.current = s;
      setKind(s.kind);
      offHidden = s.watchHidden((t) => { if (!dead) setHidden(t); });
      off = s.subscribe((remote) => {
        if (dead) return;
        clearTimeout(timer);
        loaded = true;
        const merged = { ...remote };
        // 아직 저장이 끝나지 않은 날은 화면의 내용을 지킨다.
        for (const d of [...dirty.current, ...busy.current])
          if (latest.current[d]) merged[d] = latest.current[d];
        latest.current = merged;
        setDays(merged);
        setStatus("ready");
      }, fail);
    }).catch(fail);
    return () => { dead = true; clearTimeout(timer); off(); offHidden(); };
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

  return { days, status, save, kind, update, retry, hidden, hideTag };
}
