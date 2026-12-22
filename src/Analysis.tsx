import { useState } from "react";
import { analyze, type Row } from "./analyze";
import { useMode } from "./mode";
import { fmtDur, parseDate, type Days } from "./model";

const dayName = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short" });
const clock = (ms: number) => {
  const m = Math.round(ms / 60e3);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export default function Analysis({ month, days, now }: { month: string; days: Days; now: number }) {
  const mode = useMode();
  const [active, setActive] = useState<string | null>(null);
  const a = analyze(days, month, now, mode.axis);
  const m = Number(month.slice(5));

  if (!a.count)
    return (
      <div className="empty">
        <h2>{m}월에는 아직 {mode.tab === "작업" ? "출근" : "운동"} 기록이 없어요</h2>
        <p>{mode.start}를 누르면 이곳에 {mode.time} 분석이 쌓여요.</p>
      </div>
    );

  const best = a.daily.reduce((x, d) => (d.value > x.value ? d : x));
  const shown = a.daily.find((d) => d.date === active) ?? best;
  const topBand = a.bands.reduce((x, b) => (b.value > x.value ? b : x));
  const pct = (v: number) => `${(v / 3600e3 / a.scale) * 100}%`;

  return (
    <div className="analysis">
      <div className="hero">
        <h2>{m}월에 {fmtDur(a.total)} {mode.did}</h2>
        {a.diff !== null && (
          <p>지난달{a.samePeriod && " 같은 기간"}{Math.abs(a.diff) < 60e3 ? "과 같아요" : <>보다 <b>{fmtDur(Math.abs(a.diff))}</b> {a.diff > 0 ? "많아요" : "적어요"}</>}</p>
        )}
      </div>

      <dl className="stats">
        <div><dt>{mode.count}</dt><dd>{a.count}일</dd></div>
        <div><dt>하루 평균</dt><dd>{fmtDur(a.avg)}</dd></div>
        <div><dt>{mode.startAt}</dt><dd>{a.start === null ? "–" : clock(a.start)}</dd></div>
        <div><dt>{mode.run}</dt><dd>{a.streak}일</dd></div>
      </dl>

      <section>
        <h3>{mode.perDay}</h3>
        <p className="readout" aria-live="polite">
          {dayName.format(parseDate(shown.date))} <b>{shown.value ? fmtDur(shown.value) : shown.worked ? `${mode.out} 시간 없음` : mode.none}</b>
          {!active && best.value > 0 && <span> {mode.bestDay}</span>}
        </p>
        <div className="plot" role="img" aria-label={`${m}월 ${mode.perDay} 막대그래프. 자세한 값은 아래 표에 있어요.`}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") setActive(null); }}>
          {Array.from({ length: Math.round(a.scale / mode.axis) + 1 }, (_, i) => (
            <div key={i} className="line" style={{ bottom: `${(i * mode.axis / a.scale) * 100}%` }}><span>{fmtDur(i * mode.axis * 3600e3)}</span></div>
          ))}
          <div className="bars">
            {a.daily.map((d) => (
              <div key={d.date} className={d === shown ? "on" : undefined}
                onPointerEnter={() => setActive(d.date)} onPointerDown={() => setActive(d.date)}>
                <i style={{ height: pct(d.value) }} />
              </div>
            ))}
          </div>
        </div>
        <div className="ticks" aria-hidden="true">
          {a.daily.map((d, i) => <span key={d.date}>{i === 0 || (i + 1) % 5 === 0 ? i + 1 : ""}</span>)}
        </div>
        <details>
          <summary>표로 보기</summary>
          <table>
            <thead><tr><th>날짜</th><th>{mode.time}</th></tr></thead>
            <tbody>
              {a.daily.filter((d) => d.worked).map((d) => (
                <tr key={d.date}><td>{dayName.format(parseDate(d.date))}</td><td>{d.value ? fmtDur(d.value) : `${mode.out} 시간 없음`}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <div className="pair">
        <Rows title={mode.perWeek} rows={a.weeks} fmt={(r) => (r.value ? fmtDur(r.value) : "–")} />
        <Rows title="요일별 하루 평균" rows={a.weekdays} fmt={(r) => (r.value ? fmtDur(r.value) : "–")} />
        <Rows title={mode.bands} note={topBand.value ? `${topBand.label.split(" ")[0]}${mode.bandNote}` : undefined}
          rows={a.bands} fmt={(r) => (r.value ? fmtDur(r.value) : "–")} />
        {a.tags.length > 0 && <Rows title={mode.tagDays} rows={a.tags} fmt={(r) => `${r.value}일`} />}
      </div>

      <section className="facts">
        {a.todos > 0 && <p>{mode.todo} {a.todos}개 중 <b>{a.done}개</b>를 끝냈어요.</p>}
        <p>{mode.in}과 {mode.out} 시각 {a.stamps}개 중 <b>{a.auto}개</b>는 버튼을 누른 순간 기록된 시간이에요.</p>
      </section>
    </div>
  );
}

function Rows({ title, note, rows, fmt }: { title: string; note?: string; rows: Row[]; fmt: (r: Row) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <section>
      <h3>{title}</h3>
      {note && <p className="readout">{note}</p>}
      <ul className="hbars">
        {rows.map((r) => (
          <li key={r.label}>
            <span>{r.label}</span>
            <div><i style={{ width: `${(r.value / max) * 100}%` }} /></div>
            <b>{fmt(r)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
