import { useCallback, useEffect, useRef, useState } from "react";
import type { Notify } from "./App";
import {
  CalendarError, ensureCalendar, entriesOf, forgetToken, keepToken, markSent, savedToken, sentMark, signature, syncEvents,
  type Books, type Calendars, type Entry, type Link,
} from "./gcal";

const reasonOf = (e: unknown) => {
  if (e instanceof CalendarError) {
    if (e.status === 401) return "구글 연결 시간이 지났어요. 다시 보내 주세요.";
    if (e.reason === "accessNotConfigured") return "구글 캘린더 기능이 아직 꺼져 있어요. 관리자가 켜야 해요.";
    if (e.status === 403 && /insufficient/i.test(e.reason)) return "구글 창에서 캘린더 권한을 허용해 주세요.";
  }
  if ((e as { code?: string }).code === "auth/popup-blocked") return "팝업이 막혀 있어요. 팝업을 허용한 뒤 다시 눌러 주세요.";
  if ((e as { code?: string }).code === "auth/user-mismatch") return "지금 로그인한 구글 계정으로 골라 주세요.";
  return "구글 캘린더에 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.";
};

/** 연결해 두면 기록이 바뀔 때 구글 캘린더로 보낸다. 구글 허가가 끝난 뒤에는 출근·퇴근 버튼을 누를 때(App) 다시 받는다. */
export default function CalendarSync({ calendars, link, books, today, notify }: {
  calendars: Calendars; link: Link | null | undefined; books: Books; today: string; notify: Notify;
}) {
  const [busy, setBusy] = useState(false);
  const [, redraw] = useState(0);
  const running = useRef(false);
  const list = entriesOf(books, today), sig = signature(list);
  const latest = useRef<{ list: Entry[]; sig: string }>({ list, sig });
  latest.current = { list, sig };
  const { uid } = calendars;
  const pending = !!link?.on && sentMark(uid, link.id) !== sig;
  const token = savedToken(uid);

  const send = useCallback(async (key: string, known: string | undefined, fresh: boolean) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      let id = known;
      if (fresh || !id) {
        id = await ensureCalendar(key, known);
        await calendars.setLink({ id, on: true });
      }
      const now = latest.current;
      await syncEvents(key, id, now.list);
      markSent(uid, id, now.sig);
      if (fresh) notify("구글 캘린더에 보냈어요");
    } catch (e) {
      if (e instanceof CalendarError && [401, 403, 404, 410].includes(e.status)) forgetToken();
      if (fresh) notify(reasonOf(e));
    }
    running.current = false;
    setBusy(false);
    redraw((n) => n + 1);
  }, [calendars, uid, notify]);

  // 이어서 고치는 동안에는 기다렸다가 한 번에 보낸다. 실패하면 다음에 바뀌거나 누를 때 다시 보낸다.
  useEffect(() => {
    if (!pending || !token || busy || !navigator.onLine) return;
    const id = setTimeout(() => void send(token, link!.id, false), 3000);
    return () => clearTimeout(id);
  }, [pending, sig, token, link?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const press = async () => {
    setBusy(true);
    let key = savedToken(uid);
    try {
      if (!key) { key = await calendars.authorize(); keepToken(uid, key); }
    } catch (e) {
      setBusy(false);
      if (!/popup-closed|cancelled-popup/.test((e as { code?: string }).code ?? "")) notify(reasonOf(e));
      return;
    }
    await send(key, link?.id, true);
  };

  if (link === undefined) return null;
  if (!link?.on)
    return (
      <div className="account gcal">
        <span>출근·운동 시간과 예정을 구글 캘린더의 ‘작업일지’ 캘린더에 보내요. 작업 내용은 보내지 않아요.</span>
        <button className="text" disabled={busy} onClick={press}>{busy ? "연결하는 중" : "구글 캘린더 연결"}</button>
      </div>
    );
  return (
    <div className="account gcal">
      <span role="status">구글 캘린더 · {busy ? "보내는 중이에요" : pending ? "보낼 기록이 있어요" : "모두 보냈어요"}</span>
      <span>
        <button className="text" disabled={busy} onClick={() => {
          forgetToken();
          calendars.setLink({ ...link, on: false }).catch(() => notify("연결을 끊지 못했어요. 다시 눌러 주세요."));
          notify("구글 캘린더 연결을 끊었어요. 이미 보낸 일정은 남아 있어요.");
        }}>연결 끊기</button>
        {pending && <button className="text" disabled={busy} onClick={press}>보내기</button>}
      </span>
    </div>
  );
}
