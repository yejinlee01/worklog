import { useEffect, useState } from "react";
import { parseDate } from "./model";
import { lastDays, summarize, type Visit } from "./visits";

const dayName = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short" });

export default function Visitors({ now, load }: { now: number; load: (since: string) => Promise<Visit[]> }) {
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const since = lastDays(now, 30)[0];
  useEffect(() => {
    let dead = false;
    setFailed(false);
    load(since).then((v) => { if (!dead) setVisits(v); }, () => { if (!dead) setFailed(true); });
    return () => { dead = true; };
  }, [since, attempt, load]);

  const again = () => setAttempt((n) => n + 1);
  if (failed) return <p className="notice" role="alert">방문자 통계를 불러오지 못했어요. <button className="text" onClick={again}>다시 시도</button></p>;
  if (!visits) return <p className="readout">방문자 통계를 불러오는 중이에요</p>;

  const s = summarize(visits, now);
  const max = Math.max(4, ...s.daily.map((d) => d.value));
  const step = Math.ceil(max / 4);
  const shown = s.daily.find((d) => d.date === active) ?? s.daily[29];
  const rows: [string, number][] = [["처음 온 사람", s.fresh], ["다시 온 사람", s.back], ["휴대폰", s.mobile], ["PC", s.pc], ["로그인한 사람", s.members]];

  return (
    <div className="analysis">
      <div className="hero">
        <h2>오늘 {s.today}명이 방문했어요</h2>
        <p>이 화면은 관리자 계정에만 보여요. 내 방문은 세지 않아요. <button className="text" onClick={again}>새로고침</button></p>
      </div>
      <dl className="stats">
        <div><dt>최근 7일</dt><dd>{s.week}명</dd></div>
        <div><dt>최근 30일</dt><dd>{s.total}명</dd></div>
      </dl>
      <section>
        <h3>날짜별 방문자</h3>
        <p className="readout" aria-live="polite">{dayName.format(parseDate(shown.date))} <b>{shown.value}명</b></p>
        <div className="plot" role="img" aria-label="최근 30일 날짜별 방문자 막대그래프. 자세한 값은 아래 표에 있어요."
          onPointerLeave={(e) => { if (e.pointerType === "mouse") setActive(null); }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="line" style={{ bottom: `${i * 25}%` }}><span>{i * step}명</span></div>
          ))}
          <div className="bars">
            {s.daily.map((d) => (
              <div key={d.date} className={d === shown ? "on" : undefined}
                onPointerEnter={() => setActive(d.date)} onPointerDown={() => setActive(d.date)}>
                <i style={{ height: `${(d.value / (step * 4)) * 100}%` }} />
              </div>
            ))}
          </div>
        </div>
        <div className="ticks" aria-hidden="true">
          {s.daily.map((d, i) => <span key={d.date}>{(29 - i) % 7 === 0 ? `${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8))}` : ""}</span>)}
        </div>
        <details>
          <summary>표로 보기</summary>
          <table>
            <thead><tr><th>날짜</th><th>방문자</th></tr></thead>
            <tbody>{[...s.daily].reverse().map((d) => <tr key={d.date}><td>{dayName.format(parseDate(d.date))}</td><td>{d.value}명</td></tr>)}</tbody>
          </table>
        </details>
      </section>
      <section>
        <h3>최근 30일에 온 사람</h3>
        <ul className="hbars">
          {rows.map(([label, n]) => (
            <li key={label}><span>{label}</span><div><i style={{ width: `${(n / Math.max(s.total, 1)) * 100}%` }} /></div><b>{n}명</b></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
