import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Notify } from "./App";
import { monthsNeeded, parseCode, sums, type Friendship, type Minutes, type Profile, type Social } from "./social";
import { fmtDur, ymd } from "./model";

type Person = { name: string; min?: Minutes; cheers?: { sent: string; got: string } };

export default function Friends({ social, friends, now, notify }: {
  social: Social; friends: { list: Friendship[] | null; failed: boolean }; now: number; notify: Notify;
}) {
  const [me, setMe] = useState<Profile | null | undefined>(undefined);
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [code, setCode] = useState(() => (location.hash.startsWith("#invite-") ? parseCode(location.hash) : ""));
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const { list } = friends;
  const today = ymd(now);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const mine = await social.profile(social.uid);
      setMe(mine ?? null);
      const months = monthsNeeded(Date.now());
      const rows = await Promise.all([
        social.minutes(social.uid, months).then((min) => [social.uid, { name: "나", min }] as const),
        ...(list ?? []).map(async (f) => [f.other, {
          name: (await social.profile(f.other))?.name ?? "이름 없음",
          min: f.status === "accepted" ? await social.minutes(f.other, months) : undefined,
          cheers: f.status === "accepted" ? await social.cheers(f.other) : undefined,
        }] as const),
      ]);
      setPeople(Object.fromEntries(rows));
    } catch { setFailed(true); }
  }, [social, list, today]);
  useEffect(() => { if (list) void load(); }, [load, list]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch { notify("처리하지 못했어요. 인터넷 연결을 확인해 주세요."); }
    setBusy(false);
  };

  if (failed || friends.failed)
    return <p className="notice" role="alert">친구 목록을 불러오지 못했어요. <button className="text" onClick={() => (friends.failed ? location.reload() : void load())}>다시 시도</button></p>;
  if (!list || me === undefined) return <p className="readout">친구 목록을 불러오는 중이에요</p>;
  if (!me) return <Start onSave={(name) => act(async () => setMe(await social.saveProfile(name)))} busy={busy} />;

  const add = (e: FormEvent) => {
    e.preventDefault();
    const c = parseCode(code);
    if (!c) return;
    if (!/^[a-z0-9]{10}$/.test(c)) return setMessage("초대 코드는 영문과 숫자 10자리예요.");
    void act(async () => {
      const owner = await social.ownerOf(c);
      const known = list.find((f) => f.other === owner);
      if (known?.status === "accepted") setMessage("이미 친구예요.");
      else if (known?.mine) setMessage("이미 신청했어요. 상대가 수락하면 친구가 돼요.");
      else if (known) { await social.accept(known.other); setMessage("서로 신청해서 바로 친구가 됐어요."); setCode(""); }
      else {
        const r = await social.request(c);
        setMessage(r === "sent" ? "신청을 보냈어요. 상대가 수락하면 친구가 돼요." : r === "self" ? "내 초대 코드예요." : "없는 초대 코드예요. 다시 확인해 주세요.");
        if (r === "sent") { setCode(""); if (location.hash !== "#friends") location.hash = "#friends"; }
      }
    });
  };

  const invite = async () => {
    const url = `${location.origin}${location.pathname}#invite-${me.code}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: "작업일지 친구 초대", url });
      else { await navigator.clipboard.writeText(url); notify("초대 링크를 복사했어요"); }
    } catch (e) { if ((e as Error).name !== "AbortError") notify("링크를 복사하지 못했어요. 코드를 직접 알려 주세요."); }
  };

  const name = (id: string) => people[id]?.name ?? "…";
  const incoming = list.filter((f) => f.status === "pending" && !f.mine);
  const sent = list.filter((f) => f.status === "pending" && f.mine);
  const accepted = list.filter((f) => f.status === "accepted").sort((a, b) => name(a.other).localeCompare(name(b.other), "ko"));

  return (
    <div className="friends">
      <h2>친구</h2>
      <p className="hint">친구에게는 날짜별 작업 시간만 보여요. 작업 내용, 할 일, 출퇴근 시각, 운동 기록은 보이지 않아요.</p>

      {incoming.length > 0 && (
        <section>
          <h3>받은 신청</h3>
          {incoming.map((f) => (
            <div key={f.other} className="row">
              <span>{name(f.other)}</span>
              <span>
                <button className="text" disabled={busy} onClick={() => act(() => social.remove(f.other))}>거절</button>
                <button className="solid" disabled={busy} onClick={() => act(() => social.accept(f.other))}>수락</button>
              </span>
            </div>
          ))}
        </section>
      )}

      <section>
        <h3>작업 시간 <button className="text" onClick={() => void load()}>새로고침</button></h3>
        {[social.uid, ...accepted.map((f) => f.other)].map((id) => {
          const s = sums(people[id]?.min ?? {}, now);
          return (
            <article key={id} className="friend">
              <div className="who">
                {id === social.uid ? "나" : name(id)}
                {id !== social.uid && (leaving === id
                  ? <span>
                      <button className="text" onClick={() => setLeaving(null)}>취소</button>
                      <button className="text danger" disabled={busy} onClick={() => act(async () => { await social.remove(id); setLeaving(null); })}>정말 끊기</button>
                    </span>
                  : <button className="text" onClick={() => setLeaving(id)}>친구 끊기</button>)}
              </div>
              <dl>
                <div><dt>오늘</dt><dd>{fmtDur(s.today)}</dd></div>
                <div><dt>이번 주</dt><dd>{fmtDur(s.week)}</dd></div>
                <div><dt>이번 달</dt><dd>{fmtDur(s.month)}</dd></div>
              </dl>
              {id !== social.uid && (
                <div className="cheer">
                  <span>{people[id]?.cheers?.got === today && "오늘 나를 응원했어요"}</span>
                  <button className="text" disabled={busy || !people[id]?.cheers || people[id].cheers!.sent === today}
                    onClick={() => act(async () => {
                      await social.cheer(id, today);
                      setPeople((p) => ({ ...p, [id]: { ...p[id], cheers: { ...p[id].cheers!, sent: today } } }));
                    })}>{people[id]?.cheers?.sent === today ? "응원했어요" : "응원하기"}</button>
                </div>
              )}
            </article>
          );
        })}
        <p className="hint">{accepted.length ? "퇴근을 누른 시간까지 더해져요." : "아직 친구가 없어요. 아래 초대 링크를 보내 보세요."}</p>
      </section>

      <section>
        <h3>친구 초대</h3>
        <div className="invite">
          <code>{me.code}</code>
          <button className="text" disabled={busy} onClick={() => act(async () => { setMe(await social.renewCode(me)); notify("새 코드로 바꿨어요. 이전 코드는 쓸 수 없어요."); })}>코드 바꾸기</button>
          <button className="solid" onClick={invite}>초대 링크 보내기</button>
        </div>
      </section>

      <section>
        <h3><label htmlFor="friend-code">초대 코드로 친구 신청</label></h3>
        <form className="inline" onSubmit={add}>
          <input id="friend-code" autoComplete="off" autoCapitalize="none" placeholder="받은 코드나 링크" value={code}
            onChange={(e) => { setCode(e.target.value); setMessage(""); }} />
          <button className="solid" disabled={busy}>신청</button>
        </form>
        <p className="hint" role="status">{message}</p>
        {sent.map((f) => (
          <div key={f.other} className="row">
            <span>{name(f.other)} <small>수락 대기 중</small></span>
            <button className="text" disabled={busy} onClick={() => act(() => social.remove(f.other))}>신청 취소</button>
          </div>
        ))}
      </section>

      <NameForm key={me.name} name={me.name} busy={busy} onSave={(n) => act(async () => { setMe(await social.saveProfile(n, me)); notify("이름을 바꿨어요"); })} />
    </div>
  );
}

function Start({ onSave, busy }: { onSave: (name: string) => void; busy: boolean }) {
  return (
    <div className="friends">
      <h2>친구와 작업 시간을 나눠 보세요</h2>
      <p className="hint">서로 수락한 친구끼리 날짜별 작업 시간만 볼 수 있어요. 작업 내용, 할 일, 출퇴근 시각, 운동 기록은 보이지 않아요.</p>
      <NameForm name="" busy={busy} onSave={onSave} />
    </div>
  );
}

function NameForm({ name, busy, onSave }: { name: string; busy: boolean; onSave: (name: string) => void }) {
  const [text, setText] = useState(name);
  const v = text.trim();
  return (
    <section>
      <h3><label htmlFor="my-name">친구에게 보일 이름</label></h3>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); if (v && v !== name) onSave(v); }}>
        <input id="my-name" maxLength={20} placeholder="별명도 좋아요" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="solid" disabled={busy || !v || v === name}>{name ? "바꾸기" : "시작하기"}</button>
      </form>
    </section>
  );
}
