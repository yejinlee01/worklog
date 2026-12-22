import { useMemo, useState } from "react";

/** 씨앗이 같으면 늘 같은 모양이 나오는 난수. 날짜마다 동그라미가 다르되 다시 그려도 바뀌지 않는다. */
const seeded = (seed: string) => {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5;
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
};

/** 40x40 안에 한 바퀴 반쯤 돌려 그린, 숙제 검사 동그라미 */
export const ringPath = (seed: string) => {
  const r = seeded(seed), a0 = -2.4 + r() * 0.8, tilt = r() * 3, p1 = r() * 6, p2 = r() * 6;
  const steps = 72 + Math.floor(r() * 18), pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / 54) * 2 * Math.PI, a = a0 + t;
    const rad = 16.4 + Math.sin(t * 0.37 + p1) * 1.4 + Math.sin(a * 2 + tilt) * 0.7 + Math.sin(t * 1.3 + p2) * 0.6 + Math.max(0, 12 - i) * 0.12;
    pts.push(`${(20 + Math.cos(a) * rad * 1.03).toFixed(1)} ${(20 + Math.sin(a) * rad * 0.97).toFixed(1)}`);
  }
  return `M${pts.join("L")}`;
};

/** 출근한 날에 치는 색연필 동그라미. draw면 처음 나타날 때 손으로 긋듯 그려진다. */
export function Ring({ seed, draw }: { seed: string; draw?: boolean }) {
  const [drawing] = useState(draw);
  const d = useMemo(() => ringPath(seed), [seed]);
  return (
    <svg className={`ring${drawing ? " draw" : ""}`} viewBox="0 0 40 40" aria-hidden="true">
      <path d={d} pathLength={1} />
      <path d={d} pathLength={1} className="grain" />
    </svg>
  );
}

const rnd = seeded("grain");
const GRAIN = Array.from({ length: 170 }, () => {
  const x = rnd() * 40, y = rnd() * 40, l = 0.8 + rnd() * 2;
  return `M${x.toFixed(1)} ${y.toFixed(1)}l${l.toFixed(1)} ${(-l * 1.2).toFixed(1)}`;
}).join("");

/** 색연필 결 무늬. 화면마다 한 번만 넣는다. */
export const Grain = () => (
  <svg className="defs" width="0" height="0" aria-hidden="true">
    <pattern id="grain" width="40" height="40" patternUnits="userSpaceOnUse"><path d={GRAIN} /></pattern>
  </svg>
);
