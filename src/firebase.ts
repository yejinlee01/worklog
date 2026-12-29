import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, reauthenticateWithPopup, signInWithCredential, signInWithPopup, signOut, type User } from "firebase/auth";
import {
  arrayRemove, arrayUnion, collection, connectFirestoreEmulator, deleteDoc, deleteField, doc, getDoc, getDocFromServer, getDocsFromServer, initializeFirestore, onSnapshot,
  persistentLocalCache, persistentMultipleTabManager, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from "firebase/firestore";
import { forgetToken, SCOPE, type Calendars, type Link } from "./gcal";
import type { Mode } from "./mode";
import { ymd, type Day, type Days } from "./model";
import { sharedMinutes, type Friendship, type Live, type Profile, type Social } from "./social";
import type { Patch, Project, Note, Want } from "./projects";
import type { Rule } from "./repeat";
import { clean, noSettings, type Store } from "./store";
import type { Visit } from "./visits";

const app = initializeApp(JSON.parse(import.meta.env.VITE_FIREBASE_CONFIG));
const auth = getAuth(app);
auth.languageCode = "ko";
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
const emulated = !!import.meta.env.VITE_FIREBASE_EMULATOR;
if (emulated) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

export const watchUser = (cb: (u: User | null) => void) => onAuthStateChanged(auth, cb);

export const login = async () => {
  if (emulated) {
    // 에뮬레이터 전용 가짜 계정. 실제 빌드에는 들어가지 않는다.
    const email = localStorage.getItem("test-email") ?? "tester@example.com";
    await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })));
  } else await signInWithPopup(auth, new GoogleAuthProvider());
};
/** 위젯에 넘길 구글 로그인 증표. 한 시간이면 못 쓰게 된다. */
export const googleToken = async (user: User | null) => {
  if (emulated) { const email = localStorage.getItem("test-email") ?? "tester@example.com"; return JSON.stringify({ sub: email, email, email_verified: true }); }
  const provider = new GoogleAuthProvider();
  if (user?.email) provider.setCustomParameters({ login_hint: user.email });
  const token = GoogleAuthProvider.credentialFromResult(await (user ? reauthenticateWithPopup(user, provider) : signInWithPopup(auth, provider)))?.idToken;
  if (!token) throw new Error("no token");
  return token;
};
export const loginWithToken = (token: string) => signInWithCredential(auth, GoogleAuthProvider.credential(token));

/** 새로고침까지 해서 이전 계정의 기록이 화면에 남지 않게 한다. */
export const logout = async () => { forgetToken(); await signOut(auth); location.hash = ""; location.reload(); };

const fields = <T>(p: Patch<T>) => Object.fromEntries(Object.entries(p).map(([id, x]) => [id, x ?? deleteField()]));

/** 작업은 days, 운동은 workouts에 따로 둔다. 친구에게 보이는 shares에는 날짜별 시간(분)만 쓴다. */
export const userStore = (uid: string, mode: Mode["key"]): Store => {
  const path = mode === "work" ? "days" : "workouts";
  const settings = doc(db, "users", uid, "settings", "tags");
  return {
  // 이 문서의 규칙은 본인만 읽고 쓰게 되어 있다. 지운 태그 말고 태그 순서, 목표, 반복, 프로젝트, 날짜 없는 할 일, 캘린더 연결도 함께 둔다.
  watchSettings: (cb) => onSnapshot(settings, { includeMetadataChanges: true }, (d) => {
    const v = d.data();
    cb({ hidden: v?.[mode] ?? [], order: v?.orders?.[mode] ?? [], names: v?.names?.[mode] ?? {}, goal: v?.goals?.[mode] ?? 0, rules: Object.values((v?.rules?.[mode] ?? {}) as Record<string, Rule>),
      projects: Object.values((v?.projects?.[mode] ?? {}) as Record<string, Project>), wants: Object.values((v?.wants?.[mode] ?? {}) as Record<string, Want>),
      notes: Object.values((v?.notes?.[mode] ?? {}) as Record<string, Note>), colors: v?.colors?.[mode] ?? {}, fresh: !d.metadata.fromCache });
  }, () => cb(noSettings)),
  setOrder: (tags) => setDoc(settings, { orders: { [mode]: tags } }, { merge: true }),
  changeTags: ({ hidden, order, names, rules, projects, wants, notes, colors }) => setDoc(settings, {
    ...(hidden && { [mode]: hidden }), ...(order && { orders: { [mode]: order } }), ...(names && { names: { [mode]: names } }),
    ...(rules && { rules: { [mode]: Object.fromEntries(rules.map((r) => [r.id, r])) } }),
    ...(projects && { projects: { [mode]: fields(projects) } }), ...(wants && { wants: { [mode]: fields(wants) } }),
    ...(notes && { notes: { [mode]: fields(notes) } }), ...(colors && { colors: { [mode]: fields(colors) } }),
  }, { merge: true }),
  setGoal: (hours) => setDoc(settings, { goals: { [mode]: hours } }, { merge: true }),
  setRule: (id, rule) => setDoc(settings, { rules: { [mode]: { [id]: rule ?? deleteField() } } }, { merge: true }),
  setHidden: (tag, hidden) => setDoc(settings, { [mode]: hidden ? arrayUnion(tag) : arrayRemove(tag) }, { merge: true }),
  kind: "cloud",
  subscribe(onDays, onError) {
    let server = false;
    let timer = 0;
    const off = onSnapshot(collection(db, "users", uid, path), { includeMetadataChanges: true }, (snap) => {
      const emit = () => {
        const days: Days = {};
        snap.forEach((d) => { days[d.id] = clean(d.data() as Day); });
        onDays(days, server);
      };
      clearTimeout(timer);
      if (!snap.metadata.fromCache) server = true;
      // 온라인이면 오래된 캐시 위에 쓰지 않도록 서버 응답을 잠시 기다린다.
      if (server || !navigator.onLine) emit();
      else timer = window.setTimeout(emit, 4000);
    }, onError);
    return () => { clearTimeout(timer); off(); };
  },
  async save(day) {
    // 오프라인에서도 기기에 바로 저장되고, 연결되면 Firestore가 알아서 올린다.
    // 친구에게 보일 시간(분)은 따로 저장해서 작업 내용과 섞이지 않게 한다.
    const batch = writeBatch(db);
    batch.set(doc(db, "users", uid, path, day.date), day);
    batch.set(doc(db, "shares", uid, "months", day.date.slice(0, 7)), { [path]: { [day.date]: sharedMinutes(day) } }, { merge: true });
    const sent = batch.commit();
    sent.catch(() => {});
    if (navigator.onLine) await Promise.race([sent, new Promise((r) => setTimeout(r, 5000))]);
  },
  };
};

/** 캘린더 권한은 로그인할 때가 아니라 연결을 누를 때만 묻는다. 연결 정보는 본인만 읽는 settings/tags에 함께 둔다. */
export const calendarsFor = (user: User): Calendars => {
  const settings = doc(db, "users", user.uid, "settings", "tags");
  return {
    uid: user.uid,
    async authorize() {
      const provider = new GoogleAuthProvider();
      provider.addScope(SCOPE);
      if (user.email) provider.setCustomParameters({ login_hint: user.email });
      const token = GoogleAuthProvider.credentialFromResult(await reauthenticateWithPopup(user, provider))?.accessToken;
      if (!token) throw new Error("no token");
      return token;
    },
    watchLink: (cb) => onSnapshot(settings, (d) => cb((d.data()?.calendar as Link | undefined) ?? null), () => {}),
    setLink: (link) => setDoc(settings, { calendar: link }, { merge: true }),
  };
};

const newCode = () => {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => letters[n % letters.length]).join("");
};

export const socialFor = (uid: string): Social => {
  const pairId = (other: string) => [uid, other].sort().join("_");
  const profile = async (id: string) => (await getDoc(doc(db, "profiles", id))).data() as Profile | undefined;
  const saveProfile = async (name: string, old?: Profile, code = old?.code ?? newCode()) => {
    const batch = writeBatch(db);
    if (old && old.code !== code) batch.delete(doc(db, "codes", old.code));
    if (old?.code !== code) batch.set(doc(db, "codes", code), { uid });
    batch.set(doc(db, "profiles", uid), { name, code });
    await batch.commit();
    return { name, code };
  };
  return {
    uid,
    profile,
    saveProfile,
    renewCode: (p) => saveProfile(p.name, p, newCode()),
    watch: (cb, onError) => onSnapshot(query(collection(db, "friendships"), where("members", "array-contains", uid)), (snap) =>
      cb(snap.docs.map((d) => {
        const f = d.data() as { members: string[]; from: string; status: Friendship["status"] };
        return { other: f.members.find((m) => m !== uid)!, mine: f.from === uid, status: f.status };
      })), onError),
    async request(code) {
      const owner = (await getDocFromServer(doc(db, "codes", code))).data() as { uid: string } | undefined;
      if (!owner) return "unknown";
      if (owner.uid === uid) return "self";
      const members = [uid, owner.uid].sort();
      await setDoc(doc(db, "friendships", pairId(owner.uid)), { members, from: uid, status: "pending", code });
      return "sent";
    },
    ownerOf: async (code) => ((await getDocFromServer(doc(db, "codes", code))).data() as { uid: string } | undefined)?.uid ?? null,
    accept: (other) => updateDoc(doc(db, "friendships", pairId(other)), { status: "accepted" }),
    remove: (other) => deleteDoc(doc(db, "friendships", pairId(other))),
    cheer: (other, date) => setDoc(doc(db, "cheers", other, "from", uid), { date }),
    async cheers(other) {
      const [sent, got] = await Promise.all([
        getDocFromServer(doc(db, "cheers", other, "from", uid)), getDocFromServer(doc(db, "cheers", uid, "from", other)),
      ]);
      return { sent: sent.data()?.date ?? "", got: got.data()?.date ?? "" };
    },
    async minutes(id, months) {
      const docs = await Promise.all(months.map((m) => getDocFromServer(doc(db, "shares", id, "months", m))));
      const all = (path: "days" | "workouts") => Object.assign({}, ...docs.map((d) => d.data()?.[path] ?? {}));
      return { work: all("days"), workout: all("workouts") };
    },
    publish: (mode, slot) => setDoc(doc(db, "live", uid), { [mode]: slot }, { merge: true }),
    watchLive: (id, cb, onError) => onSnapshot(doc(db, "live", id), (d) => cb((d.data() ?? {}) as Live), onError),
  };
};

export const checkAdmin = async () => {
  try { await getDocFromServer(doc(db, "admin", "me")); return true; } catch { return false; }
};

export const loadVisits = async (since: string): Promise<Visit[]> =>
  (await getDocsFromServer(query(collection(db, "visits"), where("date", ">=", since)))).docs.map((d) => d.data() as Visit);

const VISITOR = "worklog.visitor", LAST = "worklog.visit", MINE = "worklog.mine";

/** 하루에 브라우저마다 한 번만 센다. 관리자 계정으로 로그인한 적이 있는 브라우저는 세지 않는다. */
export const countVisit = async (member: boolean, admin: boolean) => {
  try {
    const date = ymd(Date.now());
    const [lastDate, lastMember] = (localStorage.getItem(LAST) ?? "").split("|");
    const known = localStorage.getItem(VISITOR);
    if (admin) {
      localStorage.setItem(MINE, "1");
      if (known && lastDate === date) await deleteDoc(doc(db, "visits", `${date}_${known}`));
      localStorage.removeItem(LAST);
      return;
    }
    if (localStorage.getItem(MINE)) return;
    const visitor = known ?? crypto.randomUUID();
    const ref = doc(db, "visits", `${date}_${visitor}`);
    if (lastDate !== date) {
      localStorage.setItem(VISITOR, visitor);
      localStorage.setItem(LAST, `${date}|${member ? 1 : 0}`);
      await setDoc(ref, { date, visitor, mobile: matchMedia("(pointer: coarse)").matches, first: !known, member, at: serverTimestamp() });
    } else if (member && lastMember !== "1") {
      localStorage.setItem(LAST, `${date}|1`);
      await updateDoc(ref, { member: true });
    }
  } catch { /* 방문 집계가 실패해도 앱 사용에는 영향을 주지 않는다. */ }
};
