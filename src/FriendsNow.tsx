import { useEffect, useState } from "react";
import { WORK, WORKOUT } from "./mode";
import { fmtDur } from "./model";
import { runningSince, useLive, type Friendship, type Social } from "./social";

/** 지금 작업 중이거나 운동 중인 친구를 캘린더 위에 보여 준다. 아무도 없으면 자리를 차지하지 않는다. */
export default function FriendsNow({ social, list, now }: { social: Social; list: Friendship[]; now: number }) {
  const key = list.filter((f) => f.status === "accepted").map((f) => f.other).sort().join(",");
  const ids = key.split(",").filter(Boolean);
  const live = useLive(social, ids);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let dead = false;
    for (const id of key.split(",").filter(Boolean))
      social.profile(id).then((p) => { if (!dead && p) setNames((all) => ({ ...all, [id]: p.name })); }).catch(() => {});
    return () => { dead = true; };
  }, [social, key]);

  const running = ids.flatMap((id) => [WORK, WORKOUT].flatMap((m) => {
    const since = runningSince(live[id]?.[m.key], m, now);
    return since === null ? [] : [{ id, m, since }];
  })).sort((a, b) => a.since - b.since);
  if (!running.length) return null;
  return (
    <ul className="friendsnow" aria-label="지금 기록 중인 친구">
      {running.map(({ id, m, since }) => (
        <li key={id + m.key}><a href="#friends" data-for={m.key}><b>{names[id] ?? "친구"}</b> {m.doing} · {fmtDur(Math.max(0, now - since))}째</a></li>
      ))}
    </ul>
  );
}
