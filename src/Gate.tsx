import { useEffect, useMemo, useState } from "react";
import type { User } from "firebase/auth";
import App from "./App";
import Connect from "./Connect";
import { desk } from "./desk";
import InstallApp from "./Install";
import { Grain, Ring } from "./Pencil";
import type { OpenStore } from "./store";
import { calendarsFor, checkAdmin, countVisit, loadVisits, login, loginWithToken, logout, socialFor, userStore, watchUser } from "./firebase";

/** 구글 로그인을 해야 앱이 열린다. */
export default function Gate() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    desk?.onToken((token) => { setError(""); loginWithToken(token).catch(() => setError("로그인하지 못했어요. 다시 눌러 주세요.")); });
    desk?.onLogout(() => void logout());
  }, []);
  useEffect(() => watchUser(async (u) => {
    setUser(u);
    if (desk) return; // 위젯은 방문으로 세지 않는다
    const isAdmin = !!u && (await checkAdmin());
    setAdmin(isAdmin);
    void countVisit(!!u, isAdmin);
  }), []);

  const uid = user?.uid;
  const openStore = useMemo((): OpenStore => async (mode) => userStore(uid!, mode), [uid]);

  const calendars = useMemo(() => (user ? calendarsFor(user) : undefined), [user]);
  const social = useMemo(() => (uid ? socialFor(uid) : undefined), [uid]);

  // 앱 안에서 열린 브라우저는 구글이 로그인을 막는다
  const inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent);
  const kakao = /KAKAOTALK/i.test(navigator.userAgent);

  const connecting = /^#widget-([0-9a-f]{32})$/.exec(location.hash)?.[1];

  if (user === undefined) return <p className="gate" role="status">불러오는 중이에요</p>;
  if (connecting && !desk) return <Connect state={connecting} user={user} />;
  if (desk) return user ? <App key={user.uid} openStore={openStore} /> : (
    <main className="gate deskgate">
      <h1>작업일지 위젯</h1>
      <p>브라우저가 열리면 작업일지에 쓰는 구글 계정으로 확인해 주세요.</p>
      <button onClick={desk.login}>로그인</button>
      {error && <p role="alert">{error}</p>}
    </main>
  );
  if (user)
    return <App key={user.uid} openStore={openStore} account={{ email: user.email ?? "", logout }} social={social} calendars={calendars} loadVisits={admin ? loadVisits : undefined} />;

  const start = async () => {
    setBusy(true);
    setError("");
    try { await login(); } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (code === "auth/popup-blocked") setError("팝업이 막혀 있어요. 팝업을 허용한 뒤 다시 눌러 주세요.");
      else if (!/popup-closed|cancelled-popup/.test(code)) setError("로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    }
    setBusy(false);
  };
  return (
    <main className="gate">
      <Grain />
      <div className="gatepic"><Ring seed="gate" draw /><h1>작업일지</h1></div>
      <p>출근하고, 작업하고, 기록해요. 쌓인 날들이 한눈에 보여요.</p>
      {kakao ? <button onClick={() => { location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`; }}>다른 브라우저로 열기</button>
        : <button disabled={busy} onClick={start}>구글로 로그인</button>}
      {inApp && <p>이 앱 안에서는 구글 로그인이 막혀 있어요. 크롬이나 사파리에서 열어 주세요.</p>}
      {!inApp && <InstallApp />}
      {error && <p role="alert">{error}</p>}
      <small>작업과 운동 내용은 본인만 볼 수 있어요. 수락한 친구에게는 시간과 진행 상태만 보여요. 방문자 수를 세기 위해 브라우저에 임의의 번호를 저장해요.</small>
    </main>
  );
}
