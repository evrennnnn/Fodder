// Friends: post workouts, like and comment on friends' posts. Talks to Firebase through friends-sdk.js.
import { FIREBASE_CONFIG } from "./friends-config.js";
import { workoutStats, computePRs, completedSets, e1rm, toDisp, tierOf, ATTRS, weekStart, weeklyTargetStreak } from "./engine.js";
import { Icon, Sheet, SidePanel, PlayerCard } from "./ui.jsx";

const { useState, useEffect, useRef, useMemo, useCallback } = React;

// ------------------------------------------------------------------ SDK loading (once, shared)
let apiPromise = null;
export function loadFriendsApi() {
  if (!FIREBASE_CONFIG && !window.__FODDER_FRIENDS_MOCK__) return Promise.resolve(null);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((res, rej) => {
    const ready = () => res((window.__FODDER_FRIENDS_MOCK__ || window.FodderFriendsSDK).create(FIREBASE_CONFIG));
    if (window.__FODDER_FRIENDS_MOCK__ || window.FodderFriendsSDK) return ready();
    const s = document.createElement("script");
    s.src = `friends-sdk.js?v=${typeof __SDK_V__ !== "undefined" ? __SDK_V__ : "dev"}`;
    s.onload = ready; s.onerror = () => { apiPromise = null; rej(new Error("Couldn't load Friends. Check your connection.")); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

// what a post carries: numbers stay in kg so each friend sees their own units
export function postSummary(state, w) {
  const st = workoutStats(w);
  const prs = computePRs(state.workouts).filter((x) => x.wid === w.id);
  const exercises = (w.exercises || []).map((ex) => {
    const ss = completedSets(ex); if (!ss.length) return null;
    const bw = ss.every((s) => !s.w);
    const top = bw ? ss.reduce((a, b) => (b.r > a.r ? b : a)) : ss.reduce((a, b) => (e1rm(b.w, b.r) > e1rm(a.w, a.r) ? b : a));
    return { name: ex.name, w: bw ? 0 : top.w, r: top.r, sets: ss.length, pr: prs.some((p) => p.name === ex.name) };
  }).filter(Boolean);
  return { wid: w.id, name: w.name || "Workout", startedAt: w.startedAt, duration: st.duration, volumeKg: Math.round(st.volume), sets: st.sets, reps: st.reps, prs: prs.length, exercises: exercises.slice(0, 8) };
}

const ago = (t) => {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return "now"; if (s < 3600) return `${Math.floor(s / 60)}m`; if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};
const TIER_COL = { bronze: "#D49A6A", silver: "#DCDFE8", gold: "#EDCB7E", elite: "#C4A8FF", icon: "#FFFFFF" };
function Avatar({ name, tier, size = 40 }) {
  return <div className="fr-av" style={{ width: size, height: size, fontSize: size * 0.42, borderColor: TIER_COL[tier] || "#77738A" }} aria-hidden="true">{(name || "?")[0].toUpperCase()}</div>;
}
function TierTag({ ovr, tier }) {
  return <span className="fr-tier" style={{ color: TIER_COL[tier] || "#B4B1C0" }}><b className="num">{ovr ?? "–"}</b> {(tier || "").toUpperCase()}</span>;
}

// ------------------------------------------------------------------ shared account state (one sign-in for Friends and cloud backup)
export const FRIENDS_CONFIGURED = () => !!FIREBASE_CONFIG || !!window.__FODDER_FRIENDS_MOCK__;
const store = { api: null, auth: undefined, err: null, subs: new Set(), started: false };
const emit = () => store.subs.forEach((f) => f());
export function startAccount() {
  if (store.started || !FRIENDS_CONFIGURED()) return;
  store.started = true; store.err = null; emit();
  loadFriendsApi().then((a) => {
    store.api = a;
    a.onAuth((au) => {
      // don't let a slow profile lookup wipe a username that was just claimed
      if (au.user && !au.profile && store.auth?.user?.uid === au.user.uid && store.auth.profile) au = { ...au, profile: store.auth.profile };
      store.auth = au;
      try { au.user ? localStorage.setItem("fodder.acct", "1") : localStorage.removeItem("fodder.acct"); } catch (e) {}
      emit();
    });
    emit();
  }).catch((e) => { store.started = false; store.err = e.message; emit(); });
}
export const accountRemembered = () => { try { return localStorage.getItem("fodder.acct") === "1"; } catch (e) { return false; } };
export function useAccount(autostart = true) {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); store.subs.add(f); return () => store.subs.delete(f); }, []);
  useEffect(() => { if (autostart) startAccount(); }, [autostart]);
  return {
    api: store.api, auth: store.auth, err: store.err, configured: FRIENDS_CONFIGURED(),
    setProfile: (p) => { store.auth = { ...(store.auth || {}), profile: p }; emit(); },
    retry: () => { store.started = false; startAccount(); },
  };
}

// ------------------------------------------------------------------ tab
export function FriendsTab({ state, r, actions, toast, postWid, clearPostWid }) {
  const acct = useAccount(true);
  const { api, auth, err } = acct;
  const configured = acct.configured;
  const [viaForm, setViaForm] = useState(false);
  useEffect(() => { if (auth && !auth.user) setViaForm(true); }, [auth?.user?.uid, auth === undefined]);


  let body;
  if (!configured) body = <NotSetUp />;
  else if (err) body = <div className="card fr-empty"><div className="h3">Friends couldn't load</div><div className="muted small">{err}</div><button className="btn ghost sm" onClick={acct.retry}>Try again</button></div>;
  else if (!api || auth === undefined) body = <div className="fr-loading"><div className="spinner" />Loading Friends…</div>;
  else if (!auth.user || (!auth.profile && viaForm)) body = <><div className="h1" style={{ marginBottom: 6 }}>Friends</div><div className="muted" style={{ marginBottom: 18 }}>Post your workouts and hype up your friends' sessions. Only friends you accept can see your posts. Your account also backs up all your Fodder data.</div><AccountForm api={api} r={r} onSignedIn={({ profile }) => { if (profile) acct.setProfile(profile); setViaForm(false); }} /></>;
  else if (!auth.profile) body = <UsernameScreen api={api} r={r} onDone={acct.setProfile} />;
  else body = <Feed api={api} me={auth.profile} r={r} setMe={acct.setProfile} state={state} actions={actions} toast={toast} postWid={postWid} clearPostWid={clearPostWid} />;

  return <div className="fr">{body}</div>;
}

function NotSetUp() {
  return (
    <>
      <div className="h1" style={{ marginBottom: 14 }}>Friends</div>
      <div className="card fr-empty">
        <div className="fr-empty-ic"><Icon n="friends" s={30} /></div>
        <div className="h3">Almost ready</div>
        <div className="muted small">Friends needs its online database connected before you can sign in. Once it's set up you'll be able to post workouts, add friends by username, and like and comment on their sessions.</div>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ sign in / create account (used here and at first launch)
export function AccountForm({ api, r, onSignedIn, startMode = "up" }) {
  const [mode, setMode] = useState(startMode); // up | in | reset
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [name, setName] = useState("");
  const [created, setCreated] = useState(false); // account made but username still needed
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(null);
  const nameOk = /^[A-Za-z0-9_.]{3,20}$/.test(name);
  const submit = async (e) => {
    e.preventDefault(); if (busy) return; setMsg(null);
    if (mode === "up" && !nameOk) return setMsg({ text: "Usernames are 3–20 letters, numbers, _ or ." });
    setBusy(true);
    try {
      if (mode === "up") {
        if (!created) { await api.signUp(email, pw); setCreated(true); }
        const p = await api.claimUsername(name, { ovr: r?.ovr ?? 0, tier: tierOf(r?.ovr ?? 0).k });
        await onSignedIn({ mode: "up", profile: p });
      } else if (mode === "in") {
        await api.signIn(email, pw);
        await onSignedIn({ mode: "in" });
      } else { await api.resetPassword(email); setMsg({ ok: true, text: "Check your email for a link to reset your password." }); }
    } catch (e2) { setMsg({ text: e2.message }); }
    setBusy(false);
  };
  const go = (m) => { setMode(m); setMsg(null); };
  return (
    <form className="card stack" onSubmit={submit}>
      <div className="h3">{mode === "up" ? "Create your account" : mode === "in" ? "Sign in" : "Reset your password"}</div>
      {!created && <input className="input" type="email" autoComplete="email" inputMode="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />}
      {mode !== "reset" && !created && <input className="input" type="password" autoComplete={mode === "up" ? "new-password" : "current-password"} placeholder={mode === "up" ? "Password (6+ characters)" : "Password"} value={pw} onChange={(e) => setPw(e.target.value)} required minLength={6} />}
      {mode === "up" && <>
        <div className="fr-at"><span>@</span><input className="input" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} placeholder="username" aria-label="Username" value={name} onChange={(e) => setName(e.target.value.replace(/[^A-Za-z0-9_.]/g, ""))} /></div>
        <div className="tiny muted" style={{ marginTop: -4 }}>{created ? "Your account is made. Pick a different username." : "Friends find you by this. 3–20 letters, numbers, _ or . It can't be changed later."}</div>
      </>}
      {msg && <div className={"small " + (msg.ok ? "good" : "bad")} role="alert">{msg.text}</div>}
      <button className="btn primary block" disabled={busy}>{busy ? "…" : mode === "up" ? (created ? "Save username" : "Create account") : mode === "in" ? "Sign in" : "Send reset link"}</button>
      {!created && <div className="fr-auth-links small">
        {mode !== "up" && <button type="button" className="link" onClick={() => go("up")}>New here? Create an account</button>}
        {mode !== "in" && <button type="button" className="link" onClick={() => go("in")}>Already have an account? Sign in</button>}
        {mode === "in" && <button type="button" className="link" onClick={() => go("reset")}>Forgot password?</button>}
      </div>}
    </form>
  );
}

function UsernameScreen({ api, r, onDone }) {
  const [name, setName] = useState(""), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null);
  const ok = /^[A-Za-z0-9_.]{3,20}$/.test(name);
  const submit = async (e) => {
    e.preventDefault(); if (!ok || busy) return; setBusy(true); setMsg(null);
    try { onDone(await api.claimUsername(name, { ovr: r?.ovr ?? 0, tier: tierOf(r?.ovr ?? 0).k })); } catch (e2) { setMsg(e2.message); }
    setBusy(false);
  };
  return (
    <>
      <div className="h1" style={{ marginBottom: 6 }}>Pick a username</div>
      <div className="muted" style={{ marginBottom: 18 }}>Friends find you by this. It can't be changed later.</div>
      <form className="card stack" onSubmit={submit}>
        <div className="fr-at"><span>@</span><input className="input" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} placeholder="username" value={name} onChange={(e) => setName(e.target.value.replace(/[^A-Za-z0-9_.]/g, ""))} /></div>
        <div className="tiny muted">3–20 letters, numbers, _ or .</div>
        {msg && <div className="small bad" role="alert">{msg}</div>}
        <button className="btn primary block" disabled={!ok || busy}>{busy ? "…" : "Continue"}</button>
      </form>
    </>
  );
}

// ------------------------------------------------------------------ feed
function Feed({ api, me, r, setMe, state, actions, toast, postWid, clearPostWid }) {
  const [viewUid, setViewUid] = useState(null); // whose profile is open
  const feedRef = useRef(null);
  useEffect(() => { const sc = feedRef.current?.closest(".scroll"); const off = sc ? feedAudio.attach(sc) : () => {}; return () => { off(); feedAudio.stop(); }; }, []);
  const [posts, setPosts] = useState(null), [feedErr, setFeedErr] = useState(null);
  const [reqs, setReqs] = useState({ incoming: [], outgoing: [] });
  const [friends, setFriends] = useState(null);
  const [people, setPeople] = useState(false);
  const [compose, setCompose] = useState(null); // workout id to post

  useEffect(() => api.onFeed(setPosts, setFeedErr), [api, me.uid]);
  useEffect(() => api.onRequests(setReqs), [api, me.uid]);
  useEffect(() => api.onFriends(setFriends), [api, me.uid]);

  // keep the card friends see on your profile up to date (rating, attributes, streaks)
  useEffect(() => {
    if (!r || friends === null) return;
    const tier = tierOf(r.ovr).k;
    const ws = weekStart(new Date()).getTime();
    const card = {
      arch: r.archetype || "Prospect",
      attrs: Object.fromEntries(ATTRS.map((a) => [a.k, r.attrs?.[a.k]?.v ?? null])),
      week: state.workouts.filter((w) => w.startedAt >= ws).length, target: state.profile.daysPerWeek || 3,
      streak: weeklyTargetStreak(state), workouts: state.workouts.length, friends: friends.length,
    };
    if (me.ovr === r.ovr && me.tier === tier && JSON.stringify(me.card || {}) === JSON.stringify(card)) return;
    const t = setTimeout(() => api.updateCard({ ovr: r.ovr, tier, card }).then(() => setMe({ ...me, ovr: r.ovr, tier, card })).catch(() => {}), 2500);
    return () => clearTimeout(t);
  }, [r?.ovr, friends?.length, state.workouts.length, JSON.stringify(r?.attrs ? ATTRS.map((a) => r.attrs[a.k]?.v) : [])]);

  const posted = state.posted || {};
  const latest = [...state.workouts].sort((a, b) => b.startedAt - a.startedAt)[0];
  const showPrompt = latest && !posted[latest.id] && Date.now() - latest.startedAt < 3 * 864e5;

  if (viewUid) return <Profile api={api} me={me} uid={viewUid} r={r} state={state} friends={friends || []} reqs={reqs} toast={toast} onBack={() => setViewUid(null)} />;
  return (
    <>
      <div className="between" style={{ marginBottom: 14 }} ref={feedRef}>
        <div className="h1">Friends</div>
        <button className="fr-people" onClick={() => setPeople(true)} aria-label={`Friends and requests${reqs.incoming.length ? `, ${reqs.incoming.length} new` : ""}`}>
          <Icon n="adduser" s={22} />{reqs.incoming.length > 0 && <span className="fr-badge num">{reqs.incoming.length}</span>}
        </button>
      </div>

      {reqs.incoming.map((q) => (
        <div key={q.id} className="card fr-req">
          <Avatar name={q.fromName} size={36} />
          <div style={{ flex: 1, minWidth: 0 }}><b>@{q.fromName}</b><div className="tiny muted">wants to be friends</div></div>
          <button className="btn primary sm" onClick={() => api.accept(q).then(() => toast({ text: `You and @${q.fromName} are friends.` })).catch((e) => toast({ text: e.message }))}>Accept</button>
          <button className="btn ghost sm" onClick={() => api.decline(q).catch(() => {})} aria-label="Decline"><Icon n="x" s={16} /></button>
        </div>
      ))}

      {showPrompt && (
        <button className="card fr-prompt" onClick={() => actions.postWorkout(latest.id)}>
          <div className="fr-prompt-ic"><Icon n="train" s={22} /></div>
          <div style={{ flex: 1, textAlign: "left" }}><b>Post {latest.name}</b><div className="tiny muted">Share today's session with your friends</div></div>
          <Icon n="right" s={18} />
        </button>
      )}

      {friends && friends.length === 0 && (
        <div className="card fr-empty">
          <div className="fr-empty-ic"><Icon n="friends" s={30} /></div>
          <div className="h3">Add your first friend</div>
          <div className="muted small">Ask your friends for their Fodder username and add them. Yours is <b>@{me.username}</b>.</div>
          <button className="btn primary sm" onClick={() => setPeople(true)}><Icon n="adduser" s={16} /> Add friends</button>
        </div>
      )}

      {feedErr && <div className="card small bad" style={{ marginBottom: 12 }}>{feedErr}</div>}
      {posts === null ? <div className="fr-loading"><div className="spinner" /></div>
        : posts.length === 0 ? (friends?.length ? <div className="muted small" style={{ textAlign: "center", padding: "30px 0" }}>No posts yet. Finish a workout and post it to get things going.</div> : null)
        : posts.map((p) => <PostCard key={p.id} p={p} me={me} api={api} units={state.profile.units} toast={toast} onProfile={setViewUid} onDeleted={() => actions.unmarkPosted(p.workout?.wid)} />)}

      {!showPrompt && state.workouts.length > 0 && <button className="btn ghost block" style={{ marginTop: 6 }} onClick={() => setCompose("pick")}><Icon n="plus" s={16} /> Post a workout</button>}

      {people && <PeopleSheet onProfile={(id) => { setPeople(false); setViewUid(id); }} api={api} me={me} reqs={reqs} friends={friends || []} toast={toast} onClose={() => setPeople(false)} />}
      {compose && <ComposeSheet state={state} onPick={(id) => { setCompose(null); actions.postWorkout(id); }} onClose={() => setCompose(null)} />}
    </>
  );
}

function PostCard({ p, me, api, units, toast, onDeleted, onProfile }) {
  const ref = useRef(null);
  const fa = feedAudio.use();
  const hasSong = !!p.song?.preview;
  useEffect(() => {
    if (!hasSong) return;
    feedAudio.register(p.id, p.song.preview);
    feedAudio.check();
    return () => feedAudio.forget(p.id);
  }, [p.id, hasSong]);
  const playingHere = hasSong && !fa.muted && fa.active === p.id;
  const [likes, setLikes] = useState([]), [comments, setComments] = useState([]);
  const [open, setOpen] = useState(false), [text, setText] = useState(""), [menu, setMenu] = useState(false), [sending, setSending] = useState(false);
  useEffect(() => api.onLikes(p.id, setLikes), [p.id]);
  useEffect(() => api.onComments(p.id, setComments), [p.id]);
  const liked = likes.some((l) => l.uid === me.uid);
  const mine = p.uid === me.uid;
  const w = p.workout || {};
  const toggleLike = () => (liked ? api.unlike(p.id) : api.like(p.id, me)).catch((e) => toast({ text: e.message }));
  const send = async (e) => { e.preventDefault(); const t = text.trim(); if (!t || sending) return; setSending(true); try { await api.comment(p.id, me, t); setText(""); setOpen(true); } catch (e2) { toast({ text: e2.message }); } setSending(false); };
  const shown = open ? comments : comments.slice(-2);
  const likeNames = likes.map((l) => (l.uid === me.uid ? "you" : `@${l.username}`));
  return (
    <article className="fr-post" ref={ref} data-pid={p.id}>
      <header className="fr-post-h">
        <button className="fr-who" onClick={() => onProfile?.(p.uid)} aria-label={`Open @${p.username}'s profile`}><Avatar name={p.username} tier={p.tier} /></button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <button className="fr-name fr-who" onClick={() => onProfile?.(p.uid)}>@{p.username} <TierTag ovr={p.ovr} tier={p.tier} /></button>
          <div className="tiny muted">{ago(p.createdAt)} · {new Date(w.startedAt || p.createdAt).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</div>
          {p.song && <SongLine song={p.song} playing={playingHere} />}
        </div>
        {mine && <div style={{ position: "relative" }}>
          <button className="btn subtle sm" onClick={() => setMenu(!menu)} aria-label="Post options"><Icon n="dots" s={20} /></button>
          {menu && <div className="fr-menu"><button onClick={() => { setMenu(false); if (confirm("Delete this post?")) api.deletePost(p.id).then(onDeleted).catch((e) => toast({ text: e.message })); }}><Icon n="trash" s={15} /> Delete post</button></div>}
        </div>}
      </header>
      {p.hasImage ? <>
        <div className="fr-media">
          <PostImage api={api} pid={p.id} ratio={p.imgRatio || 9 / 16} alt={`${p.username}'s ${w.name || "workout"}`} />
          {hasSong && <button className={"fr-mute" + (fa.muted ? "" : " on")} onClick={() => feedAudio.toggle(p.id)} aria-pressed={!fa.muted} aria-label={fa.muted ? "Turn sound on" : "Turn sound off"}><Icon n={fa.muted ? "mute" : "sound"} s={24} w={2} /></button>}
        </div>
        {p.caption && <div className="fr-caption" style={{ marginTop: 10 }}><b>@{p.username}</b> {p.caption}</div>}
      </> : <>
      {p.caption && <div className="fr-caption">{p.caption}</div>}
      <div className="fr-w">
        <div className="fr-w-name">{w.name}</div>
        <div className="fr-stats">
          <div><b className="num">{w.duration}</b><span>min</span></div>
          <div><b className="num">{Math.round(toDisp(w.volumeKg || 0, units)).toLocaleString()}</b><span>{units}</span></div>
          <div><b className="num">{w.sets}</b><span>sets</span></div>
          <div><b className="num" style={w.prs ? { color: "var(--p2)" } : null}>{w.prs || 0}</b><span>PRs</span></div>
        </div>
        {(w.exercises || []).slice(0, 4).map((e, i) => (
          <div key={i} className="fr-ex">
            <span className="fr-ex-n">{e.name}</span>
            {e.pr && <span className="fr-pr">PR</span>}
            <span className="num muted">{e.w ? `${toDisp(e.w, units)} ${units} × ${e.r}` : `${e.r} reps`}</span>
          </div>
        ))}
        {(w.exercises || []).length > 4 && <div className="tiny muted" style={{ marginTop: 4 }}>+{w.exercises.length - 4} more</div>}
      </div>
      </>}
      <div className="fr-actions">
        <button className={"fr-act" + (liked ? " on" : "")} onClick={toggleLike} aria-pressed={liked} aria-label={liked ? "Unlike" : "Like"}><Icon n="heart" s={22} />{likes.length > 0 && <span className="num">{likes.length}</span>}</button>
        <button className="fr-act" onClick={() => setOpen(!open)} aria-label="Comments"><Icon n="msg" s={21} />{comments.length > 0 && <span className="num">{comments.length}</span>}</button>
      </div>
      {likes.length > 0 && <div className="tiny muted fr-likes">Liked by {likeNames.slice(0, 3).join(", ")}{likeNames.length > 3 ? ` and ${likeNames.length - 3} more` : ""}</div>}
      {comments.length > 2 && !open && <button className="link tiny" onClick={() => setOpen(true)}>View all {comments.length} comments</button>}
      {shown.map((c) => (
        <div key={c.id} className="fr-c">
          <button className="fr-who" onClick={() => onProfile?.(c.uid)}><b>@{c.username}</b></button> {c.text}
          {(c.uid === me.uid || mine) && <button className="fr-c-x" onClick={() => api.deleteComment(p.id, c.id).catch((e) => toast({ text: e.message }))} aria-label="Delete comment"><Icon n="x" s={13} /></button>}
        </div>
      ))}
      <form className="fr-cform" onSubmit={send}>
        <input className="input" placeholder="Add a comment…" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" />
        <button className="btn subtle sm" disabled={!text.trim() || sending} aria-label="Send comment"><Icon n="send" s={18} /></button>
      </form>
    </article>
  );
}

// ------------------------------------------------------------------ feed music: the post most on screen plays its song (muted until you unmute once)
const feedAudio = (() => {
  let el = null, muted = true, active = null, raf = 0; const songs = new Map(), subs = new Set();
  const emit = () => subs.forEach((f) => f());
  const audio = () => { if (!el) { el = new Audio(); el.loop = true; el.preload = "auto"; } return el; };
  const apply = () => {
    const url = active && songs.get(active);
    if (muted || !url) { if (el) el.pause(); return; }
    const a = audio(); if (a.dataset.src !== url) { a.src = url; a.dataset.src = url; }
    a.play().catch(() => {});
  };
  // the post covering the middle of the screen is "on screen"; posts without a song are silent
  const check = () => {
    raf = 0;
    const mid = window.innerHeight * 0.45;
    let pid = null;
    document.querySelectorAll(".fr-post[data-pid]").forEach((n) => { const r = n.getBoundingClientRect(); if (r.top <= mid && r.bottom >= mid) pid = n.dataset.pid; });
    if (pid !== active) { active = pid; apply(); emit(); }
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(check); };
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { if (el) el.pause(); } else apply(); });
  return {
    register(pid, url) { songs.set(pid, url); },
    forget(pid) { songs.delete(pid); if (active === pid) { active = null; apply(); emit(); } },
    check: () => onScroll(),
    attach(scroller) { scroller.addEventListener("scroll", onScroll, { passive: true }); onScroll(); return () => scroller.removeEventListener("scroll", onScroll); },
    // tapping the sound button counts as the user gesture iPhone needs before audio can play
    toggle() { muted = !muted; check(); apply(); emit(); },
    stop() { if (el) el.pause(); active = null; emit(); },
    use() { const [, f] = useState(0); useEffect(() => { const g = () => f((x) => x + 1); subs.add(g); return () => subs.delete(g); }, []); return { muted, active }; },
  };
})();

const imgCache = new Map();
function PostImage({ api, pid, ratio, alt }) {
  const [src, setSrc] = useState(imgCache.get(pid) || null), [failed, setFailed] = useState(false);
  useEffect(() => {
    if (src) return; let gone = false;
    api.getPostImage(pid).then((d) => { if (d) imgCache.set(pid, d); if (!gone) d ? setSrc(d) : setFailed(true); }).catch(() => !gone && setFailed(true));
    return () => { gone = true; };
  }, [pid]);
  return (
    <div className="fr-img" style={{ aspectRatio: ratio }}>
      {src ? <img src={src} alt={alt} /> : failed ? <span className="tiny muted">Image unavailable</span> : <div className="spinner" />}
    </div>
  );
}
function SongLine({ song, playing }) {
  return (
    <div className={"fr-songline" + (playing ? " on" : "")}>
      <span className="fr-eq" aria-hidden="true"><i /><i /><i /></span>
      <span className="fr-songtxt">{song.title} · {song.artist}</span>
    </div>
  );
}

function ComposeSheet({ state, onPick, onClose }) {
  const recent = useMemo(() => [...state.workouts].sort((a, b) => b.startedAt - a.startedAt).slice(0, 12), [state.workouts]);
  const posted = state.posted || {};
  return (
    <Sheet title="Post a workout" onClose={onClose}>
      <div className="small muted" style={{ marginBottom: 10 }}>Pick a workout to make its image.</div>
      <div className="stack">
        {recent.map((x) => (
          <button key={x.id} className="fr-pick" onClick={() => onPick(x.id)}>
            <span style={{ flex: 1, textAlign: "left" }}><b>{x.name}</b><span className="tiny muted"> · {new Date(x.startedAt).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span></span>
            {posted[x.id] && <span className="tiny muted">Posted</span>}
            <Icon n="right" s={16} />
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function PeopleSheet({ api, me, reqs, friends, toast, onClose, onProfile }) {
  const [q, setQ] = useState(""), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null);
  const add = async (e) => {
    e.preventDefault(); const name = q.trim().replace(/^@/, ""); if (!name || busy) return; setBusy(true); setMsg(null);
    try {
      const u = await api.findUser(name);
      if (!u) setMsg({ text: `No one is called @${name}.` });
      else if (u.uid === me.uid) setMsg({ text: "That's you." });
      else if (friends.some((f) => f.uid === u.uid)) setMsg({ text: `You're already friends with @${u.username}.` });
      else if (reqs.outgoing.some((x) => x.to === u.uid)) setMsg({ text: `Request already sent to @${u.username}.` });
      else { const res = await api.sendRequest(u, me); setMsg({ ok: true, text: res === "friends" ? `You and @${u.username} are friends.` : `Request sent to @${u.username}.` }); setQ(""); }
    } catch (e2) { setMsg({ text: e2.message }); }
    setBusy(false);
  };
  return (
    <SidePanel title="Friends" onClose={onClose}>
      <div className="fr-me">
        <button className="fr-who" onClick={() => onProfile(me.uid)} aria-label="Your profile"><Avatar name={me.username} tier={me.tier} size={44} /></button>
        <button className="fr-who" style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: 700, textAlign: "left" }} onClick={() => onProfile(me.uid)}>@{me.username}</button>
        <button className="btn ghost sm" onClick={() => navigator.clipboard?.writeText(me.username).then(() => toast({ text: "Username copied." })).catch(() => {})}>Copy</button>
      </div>
      <form className="fr-add" onSubmit={add}>
        <div className="fr-at" style={{ flex: 1 }}><span>@</span><input className="input" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="Add by username" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <button className="btn primary sm" disabled={!q.trim() || busy}>{busy ? "…" : "Add"}</button>
      </form>
      {msg && <div className={"small " + (msg.ok ? "good" : "bad")} style={{ marginTop: 8 }} role="status">{msg.text}</div>}

      {reqs.incoming.length > 0 && <div className="eyebrow fr-sec">Requests</div>}
      {reqs.incoming.map((x) => (
        <div key={x.id} className="fr-row"><button className="fr-who fr-row-open" onClick={() => onProfile(x.from)}><Avatar name={x.fromName} size={34} /><b style={{ flex: 1, textAlign: "left" }}>@{x.fromName}</b></button>
          <button className="btn primary sm" onClick={() => api.accept(x).catch((e) => toast({ text: e.message }))}>Accept</button>
          <button className="btn ghost sm" onClick={() => api.decline(x).catch(() => {})}>Decline</button></div>
      ))}
      {reqs.outgoing.length > 0 && <div className="eyebrow fr-sec">Sent</div>}
      {reqs.outgoing.map((x) => (
        <div key={x.id} className="fr-row"><Avatar name={x.toName} size={34} /><b style={{ flex: 1 }}>@{x.toName}</b><span className="tiny muted">Pending</span>
          <button className="btn subtle sm" onClick={() => api.decline(x).catch(() => {})}>Cancel</button></div>
      ))}
      <div className="eyebrow fr-sec">Your friends{friends.length ? ` · ${friends.length}` : ""}</div>
      {friends.length === 0 && <div className="small muted">None yet. Share your username: <b>@{me.username}</b></div>}
      {friends.map((f) => (
        <div key={f.uid} className="fr-row"><button className="fr-who fr-row-open" onClick={() => onProfile(f.uid)}><Avatar name={f.username} tier={f.tier} size={34} /><span style={{ flex: 1, textAlign: "left" }}><b>@{f.username}</b> <TierTag ovr={f.ovr} tier={f.tier} /></span></button>
          <button className="btn subtle sm" onClick={() => { if (confirm(`Remove @${f.username} as a friend?`)) api.removeFriend(f.uid).catch((e) => toast({ text: e.message })); }}>Remove</button></div>
      ))}
      <button className="btn ghost block" style={{ marginTop: 22 }} onClick={() => api.signOut()}><Icon n="logout" s={16} /> Sign out of Friends</button>
    </SidePanel>
  );
}

// ------------------------------------------------------------------ profile (A1 · spotlight)
const cardR = (u) => ({ ovr: u?.ovr ?? 0, archetype: u?.card?.arch || "Prospect", attrs: Object.fromEntries(ATTRS.map((a) => [a.k, { v: u?.card?.attrs?.[a.k] ?? "–" }])) });

function Profile({ api, me, uid, r, state, friends, reqs, toast, onBack }) {
  const mine = uid === me.uid;
  const [u, setU] = useState(mine ? me : friends.find((f) => f.uid === uid) || null);
  const [posts, setPosts] = useState(null);
  const [open, setOpen] = useState(null), [compare, setCompare] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { api.getUser(uid).then((x) => x && setU(x)).catch(() => {}); }, [uid]);
  useEffect(() => api.onUserPosts(uid, setPosts), [uid]);
  useEffect(() => { document.querySelector(".scroll")?.scrollTo(0, 0); }, [uid]);
  const isFriend = friends.some((f) => f.uid === uid);
  const sent = reqs.outgoing.some((x) => x.to === uid), incoming = reqs.incoming.find((x) => x.from === uid);
  const c = u?.card || {};
  const tier = tierOf(u?.ovr ?? 0);
  const joined = u?.createdAt?.toMillis ? new Date(u.createdAt.toMillis()) : null;
  const act = async (fn, ok) => { if (busy) return; setBusy(true); try { await fn(); ok && toast({ text: ok }); } catch (e) { toast({ text: e.message }); } setBusy(false); };
  if (open) return <div className="prof-post"><button className="btn subtle sm" onClick={() => setOpen(null)} style={{ marginBottom: 10 }}><Icon n="left" s={18} /> Back</button><PostCard p={open} me={me} api={api} units={state.profile.units} toast={toast} onProfile={() => setOpen(null)} onDeleted={() => setOpen(null)} /></div>;
  return (
    <div className="prof">
      <div className="prof-glow" aria-hidden="true" />
      <div className="between prof-top">
        <button className="prof-back" onClick={onBack} aria-label="Back"><Icon n="left" s={20} /></button>
      </div>
      <div className="prof-hero">
        <div className="prof-card">{u ? <PlayerCard r={cardR(u)} profile={{ name: u.username }} width={214} /> : <div className="spinner" />}</div>
        <div className="prof-name">@{u?.username || "…"}</div>
        <div className="prof-arch">{(c.arch || "Prospect").toUpperCase()} · {tier.name.toUpperCase()}</div>
        <div className="prof-stats">
          <div><b className="num">{posts ? posts.length : "–"}</b><span>posts</span></div>
          <div><b className="num">{c.friends ?? "–"}</b><span>friends</span></div>
          <div><b className="num">{c.week != null ? `${c.week}/${c.target}` : "–"}</b><span>this week</span></div>
          <div><b className="num">{c.streak ?? "–"}</b><span>wk streak</span></div>
        </div>
        {!mine && <div className="prof-btns">
          {isFriend ? <button className="btn ghost" disabled={busy} onClick={() => confirm(`Remove @${u?.username} as a friend?`) && act(() => api.removeFriend(uid), `Removed @${u?.username}.`)}><Icon n="check" s={16} /> Friends</button>
            : incoming ? <button className="btn ghost" disabled={busy} onClick={() => act(() => api.accept(incoming), `You and @${u?.username} are friends.`)}>Accept request</button>
            : sent ? <button className="btn ghost" disabled>Requested</button>
            : <button className="btn ghost" disabled={busy || !u} onClick={() => act(() => api.sendRequest(u, me), `Request sent to @${u?.username}.`)}><Icon n="adduser" s={16} /> Add friend</button>}
          <button className="btn primary" disabled={!u || !r} onClick={() => setCompare(true)}>Compare cards</button>
        </div>}
        {mine && <div className="tiny muted" style={{ marginTop: 12 }}>This is how friends see your profile{joined ? ` · joined ${joined.toLocaleDateString(undefined, { month: "short", year: "numeric" })}` : ""}.</div>}
      </div>
      {posts === null ? <div className="fr-loading"><div className="spinner" /></div>
        : posts.length === 0 ? <div className="muted small" style={{ textAlign: "center", padding: "26px 0" }}>{mine || isFriend ? "No posts yet." : "Become friends to see their posts."}</div>
        : <div className="prof-grid">{posts.map((p) => <PostThumb key={p.id} p={p} api={api} units={state.profile.units} onClick={() => setOpen(p)} />)}</div>}
      {compare && <CompareSheet me={me} r={r} u={u} onClose={() => setCompare(false)} />}
    </div>
  );
}

function PostThumb({ p, api, units, onClick }) {
  const [src, setSrc] = useState(imgCache.get(p.id) || null);
  useEffect(() => { if (!p.hasImage || src) return; let gone = false; api.getPostImage(p.id).then((d) => { if (d) { imgCache.set(p.id, d); !gone && setSrc(d); } }).catch(() => {}); return () => { gone = true; }; }, [p.id]);
  const w = p.workout || {};
  return (
    <button className="prof-thumb" onClick={onClick} aria-label={`${w.name || "Workout"} post`}>
      {src ? <img src={src} alt="" /> : <div className="prof-thumb-ph"><b className="num">{Math.round(toDisp(w.volumeKg || 0, units)).toLocaleString()}</b><span>{(w.name || "Workout").toUpperCase()}</span></div>}
      {p.song && <span className="prof-thumb-music"><Icon n="music" s={13} /></span>}
    </button>
  );
}

function CompareSheet({ me, r, u, onClose }) {
  const them = u?.card?.attrs || {};
  return (
    <Sheet title="Compare cards" onClose={onClose}>
      <div className="cmp-cards">
        <div><PlayerCard r={r} profile={{ name: me.username }} width={128} frame={false} /><div className="tiny muted">You</div></div>
        <div className="cmp-vs">VS</div>
        <div><PlayerCard r={cardR(u)} profile={{ name: u.username }} width={128} frame={false} /><div className="tiny muted">@{u.username}</div></div>
      </div>
      <div className="cmp-rows">
        {[["OVR", r?.ovr, u?.ovr], ...ATTRS.map((a) => [a.ab, r?.attrs?.[a.k]?.v, them[a.k]])].map(([k, a, b]) => {
          const an = typeof a === "number" ? a : null, bn = typeof b === "number" ? b : null;
          const aw = an != null && (bn == null || an > bn), bw = bn != null && (an == null || bn > an);
          return (
            <div key={k} className={"cmp-row" + (k === "OVR" ? " ovr" : "")}>
              <b className={"num" + (aw ? " win" : "")}>{an ?? "–"}</b>
              <div className="cmp-bar l"><i style={{ width: `${an ?? 0}%` }} className={aw ? "win" : ""} /></div>
              <span>{k}</span>
              <div className="cmp-bar"><i style={{ width: `${bn ?? 0}%` }} className={bw ? "win" : ""} /></div>
              <b className={"num" + (bw ? " win" : "")}>{bn ?? "–"}</b>
            </div>
          );
        })}
      </div>
      <div className="tiny muted" style={{ marginTop: 12 }}>Their numbers update whenever they open Fodder.</div>
    </Sheet>
  );
}

// ------------------------------------------------------------------ your own profile (opened from the photo on Home)
export function MyProfile({ state, r, onBack, onSettings, onEdit, onRating, onSignIn, toast }) {
  const acct = useAccount(false);
  const me = acct.auth?.profile, api = acct.api;
  const [posts, setPosts] = useState(null), [friendsN, setFriendsN] = useState(null), [open, setOpen] = useState(null);
  useEffect(() => { if (!api || !me) return; return api.onUserPosts(me.uid, setPosts); }, [api, me?.uid]);
  useEffect(() => { if (!api || !me) return; return api.onFriends((l) => setFriendsN(l.length)); }, [api, me?.uid]);
  const ws = weekStart(new Date()).getTime();
  const week = state.workouts.filter((w) => w.startedAt >= ws).length, target = state.profile.daysPerWeek || 3;
  const streakW = weeklyTargetStreak(state);
  const tier = tierOf(r?.ovr ?? 0);
  const name = me ? `@${me.username}` : state.profile.name;
  return (
    <div className="overlay"><div className="scroll">
      {open ? <div className="prof-post"><button className="btn subtle sm" onClick={() => setOpen(null)} style={{ marginBottom: 10 }}><Icon n="left" s={18} /> Back</button><PostCard p={open} me={me} api={api} units={state.profile.units} toast={toast} onProfile={() => setOpen(null)} onDeleted={() => setOpen(null)} /></div> : (
      <div className="prof">
        <div className="prof-glow" aria-hidden="true" />
        <div className="between prof-top">
          <button className="prof-back" onClick={onBack} aria-label="Back"><Icon n="left" s={20} /></button>
          <button className="prof-back" onClick={onSettings} aria-label="Settings"><Icon n="gear" s={20} /></button>
        </div>
        <div className="prof-hero">
          <div className="prof-card">{r ? <PlayerCard r={r} profile={{ name: me?.username || state.profile.name, photo: state.profile.photo }} width={214} onClick={onRating} /> : null}</div>
          <div className="prof-name">{name}</div>
          <div className="prof-arch">{(r?.archetype || "Prospect").toUpperCase()} · {tier.name.toUpperCase()}</div>
          <div className="prof-stats">
            <div><b className="num">{me ? (posts ? posts.length : "–") : state.workouts.length}</b><span>{me ? "posts" : "workouts"}</span></div>
            {me && <div><b className="num">{friendsN ?? "–"}</b><span>friends</span></div>}
            <div><b className="num">{week}/{target}</b><span>this week</span></div>
            <div><b className="num">{streakW}</b><span>wk streak</span></div>
          </div>
          <div className="prof-btns">
            <button className="btn ghost" onClick={onEdit}><Icon n="edit" s={16} /> Edit profile</button>
            <button className="btn primary" onClick={onRating}>Rating breakdown</button>
          </div>
        </div>
        {!me ? (
          <div className="card fr-empty" style={{ margin: "22px 16px 0" }}>
            <div className="h3">Post your workouts</div>
            <div className="muted small">Sign in to post workouts, add friends, and back up your data.</div>
            <button className="btn primary sm" onClick={onSignIn}>Sign in or create account</button>
          </div>
        ) : posts === null ? <div className="fr-loading"><div className="spinner" /></div>
          : posts.length === 0 ? <div className="muted small" style={{ textAlign: "center", padding: "26px 0" }}>No posts yet. Finish a workout and post it.</div>
          : <div className="prof-grid">{posts.map((p) => <PostThumb key={p.id} p={p} api={api} units={state.profile.units} onClick={() => setOpen(p)} />)}</div>}
      </div>)}
    </div></div>
  );
}
