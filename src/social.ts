import { useEffect, useState } from "react";
import type { Mode } from "./mode";
import { findOpen, parseDate, shiftMonth, ymd, type Day, type Days } from "./model";

export type Profile = { name: string; code: string };
export type Friendship = { other: string; mine: boolean; status: "pending" | "accepted" };
export type Minutes = Record<string, number>;
/** 작업과 운동의 날짜별 시간(분) */
export type Shared = Record<Mode["key"], Minutes>;
/** open은 지금 기록 중인 시작 시각, first는 가장 최근 기록한 날의 첫 시작 시각 */
export type Slot = { open: number | null; first: number | null };
export type Live = Partial<Record<Mode["key"], Slot>>;
export type Social = {
  uid: string;
  profile(uid: string): Promise<Profile | undefined>;
  saveProfile(name: string, old?: Profile): Promise<Profile>;
  renewCode(p: Profile): Promise<Profile>;
  watch(cb: (list: Friendship[]) => void, onError: () => void): () => void;
  ownerOf(code: string): Promise<string | null>;
  request(code: string): Promise<"sent" | "self" | "unknown">;
  accept(uid: string): Promise<void>;
  remove(uid: string): Promise<void>;
  /** 친구에게 보내는 하루 한 번의 응원. 날짜만 남는다. */
  cheer(uid: string, date: string): Promise<void>;
  cheers(uid: string): Promise<{ sent: string; got: string }>;
  minutes(uid: string, months: string[]): Promise<Shared>;
  /** 지금 작업 중, 운동 중인지를 친구에게 알린다. */
  publish(mode: Mode["key"], slot: Slot): Promise<void>;
  watchLive(uid: string, cb: (live: Live) => void, onError: () => void): () => void;
};

/** 친구에게 공개하는 날짜별 합계. 끝까지 찍힌 시간만 더한다. */
export const sharedMinutes = (d: Day) =>
  Math.floor(d.sessions.reduce((sum, s) => sum + (s.out === null ? 0 : s.out - s.in), 0) / 60_000);

/** 친구에게 공개하는 시작 시각. 작업 내용은 담지 않는다. */
export const slotOf = (days: Days): Slot => {
  const last = Object.values(days).filter((d) => d.sessions.length).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  return { open: findOpen(days)?.session.in ?? null, first: last ? Math.min(...last.sessions.map((s) => s.in)) : null };
};
/** 진행 중이면 시작 시각. 끝내기를 깜빡한 기록은 진행 중으로 보지 않는다. */
export const runningSince = (slot: Slot | undefined, mode: Mode, now: number) =>
  slot?.open != null && now - slot.open < mode.staleHours * 3600e3 ? slot.open : null;
/** 오늘 처음 시작한 시각 */
export const startedToday = (slot: Slot | undefined, now: number) =>
  slot?.first != null && ymd(slot.first) === ymd(now) ? slot.first : null;

export const monthsNeeded = (now: number) => {
  const m = ymd(now).slice(0, 7);
  return [shiftMonth(m, -1), m]; // 이번 주가 지난달에 걸칠 수 있다
};

/** 이번 주는 달력과 같이 일요일부터 센다. */
export const sums = (min: Minutes, now: number) => {
  const today = ymd(now);
  const d = parseDate(today);
  const sunday = ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()));
  const add = (ok: (date: string) => boolean) =>
    Object.entries(min).reduce((s, [date, m]) => s + (date <= today && ok(date) ? m : 0), 0) * 60_000;
  return { today: add((x) => x === today), week: add((x) => x >= sunday), month: add((x) => x.startsWith(today.slice(0, 7))) };
};

/** 코드만 넣어도, 초대 링크를 통째로 붙여 넣어도 된다. */
export const parseCode = (raw: string) => (raw.includes("#invite-") ? raw.split("#invite-")[1] : raw).trim().toLowerCase();

export const useFriendships = (social?: Social) => {
  const [list, setList] = useState<Friendship[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => social?.watch(setList, () => setFailed(true)), [social]);
  return { list, failed };
};

/** 시작하거나 끝낼 때, 시간을 고칠 때마다 상태를 올린다. 오프라인이면 연결된 뒤 올라간다. */
export const usePublish = (social: Social | undefined, mode: Mode["key"], slot: Slot | null) => {
  const ready = !!slot, open = slot?.open ?? null, first = slot?.first ?? null;
  useEffect(() => {
    if (social && ready) social.publish(mode, { open, first }).catch(() => {});
  }, [social, mode, ready, open, first]);
};

/** 나와 친구들의 지금 상태를 실시간으로 받는다. */
export const useLive = (social: Social, ids: string[]) => {
  const [live, setLive] = useState<Record<string, Live>>({});
  const key = ids.join(",");
  useEffect(() => {
    setLive({});
    const put = (id: string, value: Live) => setLive((all) => ({ ...all, [id]: value }));
    const offs = key.split(",").filter(Boolean).map((id) => social.watchLive(id, (v) => put(id, v), () => put(id, {})));
    return () => offs.forEach((off) => off());
  }, [social, key]);
  return live;
};
