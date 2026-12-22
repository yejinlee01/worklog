import { useEffect, useState } from "react";
import { parseDate, shiftMonth, ymd, type Day } from "./model";

export type Profile = { name: string; code: string };
export type Friendship = { other: string; mine: boolean; status: "pending" | "accepted" };
export type Minutes = Record<string, number>;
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
  minutes(uid: string, months: string[]): Promise<Minutes>;
};

/** 친구에게 공개하는 유일한 값. 퇴근까지 찍힌 시간만 더한다. */
export const sharedMinutes = (d: Day) =>
  Math.floor(d.sessions.reduce((sum, s) => sum + (s.out === null ? 0 : s.out - s.in), 0) / 60_000);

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
