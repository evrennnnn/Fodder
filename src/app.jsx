import { EQUIP_PRESETS, emptyState, computeRating, archetype, xpLevel, dayKey, streak, weeklyTargetStreak, validateImport, toDisp, GOALS, libByName, alternativesFor, uid, prescribe, computePRs, ATTRS, estMinutes, unitPrefs, UNIT_OPTS, METRIC, IMPERIAL, heightText, waterIn, waterOut } from "./engine.js";
const UKEY = { units: "w", heightUnit: "h", lenUnit: "len", distUnit: "dist", volUnit: "vol" };
import { loadLocal, saveLocal, canStore, requestPersist, backupJSON, saveBackupFile } from "./platform.js";
import { Icon, Overlay, Sheet, Field, Seg } from "./ui.jsx";
import { Onboarding } from "./onboarding.jsx";
import { Home, CheckinSheet, RateUp, PlayerPage } from "./home.jsx";
import { Train, Generator, ActiveWorkout, startWorkoutState, convertActive, WorkoutDetail, CardioSheet } from "./train.jsx";
import { Progress, BodySheet } from "./progress.jsx";
import { Nutrition } from "./nutrition.jsx";
import { FriendsTab, MyProfile, accountRemembered, FRIENDS_CONFIGURED } from "./friends.jsx";
import { AccountGate, useCloudSync, NewerBackupSheet, AccountSettings, AccountOverlay, skippedAccount } from "./account.jsx";
import { ShareComposer } from "./share.jsx";
const { useState, useEffect, useMemo, useRef, useCallback } = React;

const TABS = [["home", "Home", "home"], ["progress", "Progress", "progress"], ["train", "Train", "train"], ["nutrition", "Nutrition", "nutrition"], ["friends", "Friends", "friends"]];

function App() {
  const [state, setState] = useState(() => loadLocal() || emptyState());
  const [tab, setTab] = useState("home");
  const [progressTab, setProgressTab] = useState("overview");
  const [overlay, setOverlay] = useState(null);
  const [postWid, setPostWid] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState(null);
  const [rateUp, setRateUp] = useState(null);
  const scrollRef = useRef(null);
  const storable = useMemo(canStore, []);
  const [gateSkip, setGateSkip] = useState(false);
  const sync = useCloudSync({ state, setState, toast: setToast, enabled: accountRemembered() || (!state.profile && !skippedAccount()) });

  useEffect(() => { requestPersist(); }, []);
  useEffect(() => { saveLocal(state); }, [state]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3800); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { scrollRef.current && (scrollRef.current.scrollTop = 0); }, [tab]);

  const update = useCallback((fn) => setState((s) => { const n = structuredClone(s); fn(n); n.updatedAt = Date.now(); return n; }), []);
  const r = useMemo(() => { const x = computeRating(state); if (x) x.archetype = archetype(x); return x; }, [state]);
  const lvl = useMemo(() => xpLevel(state), [state]);

  // daily rating snapshot + best streak bookkeeping
  const sig = r ? r.ovr + ":" + ATTRS.map((a) => r.attrs[a.k].v).join(",") : "";
  useEffect(() => {
    if (!r) return;
    const today = dayKey();
    const h = state.ratingHistory || [];
    const last = h[h.length - 1];
    const st = streak(state), wst = weeklyTargetStreak(state);
    const snap = { date: today, ovr: r.ovr, a: Object.fromEntries(ATTRS.map((a) => [a.k, r.attrs[a.k].v])) };
    const same = last && last.date === today && last.ovr === snap.ovr && ATTRS.every((a) => last.a?.[a.k] === snap.a[a.k]);
    if (same && st <= (state.bestStreak || 0) && wst <= (state.bestWeekStreak || 0)) return;
    update((s) => {
      const hh = s.ratingHistory || (s.ratingHistory = []);
      if (!same) { if (hh.length && hh[hh.length - 1].date === today) hh[hh.length - 1] = snap; else hh.push(snap); }
      s.bestStreak = Math.max(s.bestStreak || 0, st);
      s.bestWeekStreak = Math.max(s.bestWeekStreak || 0, wst);
    });
  }, [sig]);

  // rating change animation
  useEffect(() => {
    if (!r || rateUp || overlay?.share || (state.active && overlay === "workout")) return;
    if (state.lastSeenOvr == null) { update((s) => { s.lastSeenOvr = r.ovr; }); return; }
    if (r.ovr > state.lastSeenOvr) setRateUp({ from: state.lastSeenOvr, to: r.ovr });
    else if (r.ovr < state.lastSeenOvr) { setToast({ text: `Rating adjusted to ${r.ovr}. Tap your card to see why.` }); update((s) => { s.lastSeenOvr = r.ovr; }); }
  }, [r?.ovr, overlay]);

  const recalc = (d) => { d.estMin = estMinutes(d.exercises); };
  const actions = {
    openCard: () => setOverlay("card"), openSettings: () => setOverlay("settings"), openMe: () => setOverlay("me"), goNutrition: () => setTab("nutrition"),
    openYears: () => { setProgressTab("years"); setTab("progress"); }, progressTab,
    openGenerator: () => setSheet("gen"), openCheckin: () => setSheet("checkin"), openCardio: () => setSheet("cardio"), openBody: () => setSheet("body"),
    startWorkout: (di) => { if (!state.active) update((s) => { s.active = startWorkoutState(s, di); }); setOverlay("workout"); },
    resumeWorkout: () => setOverlay("workout"), minimizeWorkout: () => setOverlay(null),
    updateActive: (fn) => update((s) => fn(s.active)),
    discardWorkout: () => { update((s) => { s.active = null; }); setOverlay(null); },
    finishWorkout: ({ rpe, pain, notes }) => {
      const w = { ...convertActive(state.active, state.profile.units), rpe, pain, notes };
      const prs = computePRs([...state.workouts, w]).filter((x) => x.wid === w.id).length;
      update((s) => { s.workouts.push(w); if (w.dayIndex != null && s.program) s.nextDay = (w.dayIndex + 1) % s.program.days.length; s.active = null; });
      setOverlay({ share: w.id, fresh: true }); setTab("home");
      setToast({ text: `Workout saved${prs ? ` with ${prs} PR${prs > 1 ? "s" : ""}` : ""}. Attributes updated.` });
    },
    openWorkout: (id) => setOverlay({ wid: id }),
    shareWorkout: (id) => setOverlay({ share: id, back: overlay }),
    postWorkout: (id) => setOverlay({ share: id, back: overlay?.wid ? overlay : null }),
    markPosted: (wid, pid) => update((s) => { s.posted = { ...(s.posted || {}), [wid]: pid }; }),
    unmarkPosted: (wid) => update((s) => { if (s.posted && wid) { const p = { ...s.posted }; delete p[wid]; s.posted = p; } }),
    editWorkout: (id, exercises) => update((s) => { const w = s.workouts.find((x) => x.id === id); if (w) w.exercises = exercises; }),
    deleteWorkout: (id) => update((s) => { s.workouts = s.workouts.filter((x) => x.id !== id); }),
    deleteCardio: (id) => update((s) => { s.cardio = s.cardio.filter((x) => x.id !== id); }),
    saveProgram: (p) => { update((s) => { s.program = p; s.nextDay = 0; }); setSheet(null); setTab("train"); setToast({ text: "Program saved. Day 1 is up next." }); },
    replaceInProgram: (di, ei, name) => update((s) => { const ex = s.program.days[di].exercises[ei]; const lib = libByName(name); s.program.days[di].exercises[ei] = { ...ex, id: uid(), name, muscle: lib?.m || ex.muscle, alts: alternativesFor(name, s.profile.equipment, s.profile.avoid).slice(0, 3) }; }),
    editProgramEx: (di, ei, patch) => update((s) => { const ex = s.program.days[di].exercises[ei]; Object.assign(ex, patch); if (ex.repHigh < ex.repLow) ex.repHigh = ex.repLow; recalc(s.program.days[di]); }),
    moveProgramEx: (di, ei, dir) => update((s) => { const l = s.program.days[di].exercises; const [e] = l.splice(ei, 1); l.splice(ei + dir, 0, e); }),
    addProgramEx: (di, name) => update((s) => { const lib = libByName(name); const pr = lib ? prescribe(s.profile.goal, lib, s.program.intensity || "moderate", s.profile.experience) : { sets: 3, repLow: 8, repHigh: 12, rest: 90, rir: "1–2" }; const d = s.program.days[di]; d.exercises.push({ id: uid(), name, muscle: lib?.m || "other", ...pr, alts: lib ? alternativesFor(name, s.profile.equipment, s.profile.avoid).slice(0, 3) : [] }); recalc(d); }),
    removeFromProgram: (di, ei) => update((s) => { s.program.days[di].exercises.splice(ei, 1); recalc(s.program.days[di]); }),
    usePublicGym: () => { update((s) => { s.profile.equipment = [...EQUIP_PRESETS.gym]; if (!s.profile.style || s.profile.style === "balanced") s.profile.style = "machines"; }); setSheet("gen"); setToast({ text: "All gym equipment added. Rebuild your plan to include machines." }); },
    deleteBody: (id) => update((s) => { s.body = s.body.filter((x) => x.id !== id); }),
    water: (d, ml) => update((s) => { const n = s.nutrition[d] || (s.nutrition[d] = { meals: [], water: 0 }); n.water = Math.max(0, (n.water || 0) + ml); }),
    addFood: (d, m) => update((s) => { const n = s.nutrition[d] || (s.nutrition[d] = { meals: [], water: 0 }); n.meals.push(m); }),
    removeFood: (d, id) => update((s) => { const n = s.nutrition[d]; if (n) n.meals = n.meals.filter((m) => m.id !== id); }),
  };

  const restore = (data) => { setState({ ...data, updatedAt: Date.now() }); setSheet(null); setToast({ text: "Backup restored." }); };

  if (!state.profile) {
    const signed = !!sync.acct.auth?.user;
    if (FRIENDS_CONFIGURED() && !signed && !gateSkip && !skippedAccount()) return (
      <>
        <AccountGate onSkip={() => setGateSkip(true)} onRestoreFile={() => setSheet("restore")} />
        {sheet === "restore" && <RestoreSheet onClose={() => setSheet(null)} onRestore={restore} />}
      </>
    );
    if (signed && !sync.checked) return <div className="scroll"><div className="fr-loading" style={{ paddingTop: "40vh" }}><div className="spinner" />Checking your account backup…</div></div>;
    return (
      <>
        <Onboarding onRestore={() => setSheet("restore")} onDone={(p) => {
          const n = { ...state, profile: p, updatedAt: Date.now() };
          const rr = computeRating(n); rr.archetype = archetype(rr);
          n.lastSeenOvr = rr.ovr;
          setState(n);
          setRateUp({ from: 0, to: rr.ovr, intro: true });
        }} />
        {sheet === "restore" && <RestoreSheet onClose={() => setSheet(null)} onRestore={restore} />}
      </>
    );
  }
  if (overlay === "editProfile") return <Onboarding initial={state.profile} onCancel={() => setOverlay("me")} onDone={(p) => { update((s) => { s.profile = p; }); setOverlay("me"); setToast({ text: "Profile saved. Targets and rating recalculated." }); }} />;

  return (
    <div className="app">
      <div className="scroll" ref={scrollRef}>
        {tab === "home" && <Home state={state} r={r} lvl={lvl} actions={actions} />}
        {tab === "train" && <Train state={state} actions={actions} />}
        {tab === "progress" && <Progress key={progressTab} state={state} actions={actions} />}
        {tab === "nutrition" && <Nutrition state={state} r={r} actions={actions} />}
        {tab === "friends" && <FriendsTab state={state} r={r} actions={actions} toast={setToast} postWid={postWid} clearPostWid={() => setPostWid(null)} />}
      </div>
      {state.active && overlay !== "workout" && (
        <button className="card accent between" onClick={() => setOverlay("workout")} style={{ position: "absolute", left: 12, right: 12, bottom: "calc(env(safe-area-inset-bottom) + 72px)", zIndex: 19, padding: "10px 14px" }}>
          <span className="row"><Icon n="timer" s={18} style={{ color: "var(--p)" }} /><span className="h3">{state.active.name} in progress</span></span><span className="small" style={{ color: "var(--p2)" }}>Resume</span>
        </button>
      )}
      <nav className="nav" aria-label="Main">
        {TABS.map(([k, l, ic]) => (
          <button key={k} onClick={() => { setTab(k); setOverlay(null); if (k === "progress") setProgressTab("overview"); }} aria-current={tab === k ? "page" : undefined} className={(tab === k ? "on" : "") + (k === "train" ? " main" : "")}>{k === "train" ? <><span className="disc"><Icon n={ic} s={28} w={2.2} /></span><span className="disc-gap" /></> : <Icon n={ic} s={23} />}{l}</button>
        ))}
      </nav>

      {(overlay === "card" || overlay === "cardMe") && <PlayerPage state={state} r={r} lvl={lvl} onBack={() => setOverlay(overlay === "cardMe" ? "me" : null)} />}
      {overlay === "account" && <AccountOverlay sync={sync} onClose={() => setOverlay("settings")} />}
      {sync.newer && <NewerBackupSheet newer={sync.newer} onPick={sync.resolveNewer} />}
      {overlay === "me" && <MyProfile state={state} r={r} toast={setToast} onBack={() => setOverlay(null)} onSettings={() => setOverlay("settings")} onEdit={() => setOverlay("editProfile")} onRating={() => setOverlay("cardMe")} onSignIn={() => setOverlay("account")} />}
      {overlay === "settings" && <Settings sync={sync} onSignIn={() => setOverlay("account")} state={state} storable={storable} update={update} onRestore={restore} onReset={() => { setState({ ...emptyState(), updatedAt: Date.now() }); setOverlay(null); }} onBack={() => setOverlay("me")} onEdit={() => setOverlay("editProfile")} toast={setToast} />}
      {overlay === "workout" && state.active && <ActiveWorkout state={state} actions={actions} />}
      {overlay?.share && <ShareComposer state={state} r={r} wid={overlay.share} fresh={overlay.fresh} toast={setToast} onClose={() => setOverlay(overlay.back || null)}
        onPosted={(wid, pid) => { actions.markPosted(wid, pid); setOverlay(null); setTab("friends"); setToast({ text: "Posted to your friends." }); }} />}
      {overlay?.wid && <WorkoutDetail state={state} id={overlay.wid} actions={actions} onBack={() => setOverlay(null)} />}

      {sheet === "gen" && <Generator state={state} onSave={actions.saveProgram} onClose={() => setSheet(null)} />}
      {sheet === "checkin" && <CheckinSheet existing={state.checkins[dayKey()]} onClose={() => setSheet(null)} onSave={(c) => { update((s) => { s.checkins[dayKey()] = c; }); setSheet(null); setToast({ text: "Check-in saved. Recovery updated." }); }} />}
      {sheet === "cardio" && <CardioSheet units={unitPrefs(state.profile)} onClose={() => setSheet(null)} onSave={(c) => { update((s) => { s.cardio.push(c); }); setSheet(null); setToast({ text: "Cardio saved. Endurance updated." }); }} />}
      {sheet === "body" && <BodySheet units={unitPrefs(state.profile)} onClose={() => setSheet(null)} onSave={(b) => { update((s) => { s.body.push(b); }); setSheet(null); setToast({ text: "Body check-in saved." }); }} />}

      {toast && <div className="toast" role="status"><Icon n="check" s={18} style={{ color: "var(--good)" }} />{toast.text}</div>}
      {rateUp && <RateUp {...rateUp} r={r} profile={state.profile} level={lvl.level} onClose={() => { update((s) => { s.lastSeenOvr = r.ovr; }); setRateUp(null); }} />}
    </div>
  );
}

function RestoreSheet({ onRestore, onClose }) {
  const [paste, setPaste] = useState("");
  const [imp, setImp] = useState(null);
  const [err, setErr] = useState("");
  const read = (text) => { setErr(""); try { setImp(validateImport(JSON.parse(text))); } catch (e) { setErr(e instanceof SyntaxError ? "That isn't a valid backup. Paste the whole text from Copy backup." : e.message); } };
  if (imp) return (
    <Sheet title="Restore backup?" onClose={onClose}>
      <div className="stack">
        <div className="small muted">This replaces everything currently in Fodder with the backup: {imp.workouts.length} workouts, {Object.keys(imp.nutrition).length} nutrition days, {imp.cardio.length} cardio sessions{imp.profile ? `, profile for ${imp.profile.name}` : ""}.</div>
        <div className="grid2"><button className="btn ghost" onClick={() => setImp(null)}>Back</button><button className="btn primary" onClick={() => onRestore(imp)}>Restore</button></div>
      </div>
    </Sheet>
  );
  return (
    <Sheet title="Restore a backup" onClose={onClose}>
      <div className="stack">
        <label className="btn ghost block" style={{ cursor: "pointer" }}><Icon n="upload" s={16} /> Choose backup file<input type="file" accept="application/json,.json,text/plain" hidden onChange={(e) => { const f = e.target.files[0]; if (f) f.text().then(read); }} /></label>
        <Field label="Or paste a backup"><textarea id="imp-paste" className="input" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste the text from Copy backup" /></Field>
        <button className="btn primary" disabled={!paste.trim()} onClick={() => read(paste)}>Restore from pasted backup</button>
        {err && <div className="errtxt">{err}</div>}
      </div>
    </Sheet>
  );
}

function Settings({ sync, onSignIn, state, storable, update, onRestore, onReset, onBack, onEdit, toast }) {
  const p = state.profile, u = p.units, U = unitPrefs(p);
  // write every unit explicitly so changing one never flips the others
  const setUnits = (patch) => update((s) => { const cur = unitPrefs(s.profile); Object.assign(s.profile, { units: cur.w, heightUnit: cur.h, lenUnit: cur.len, distUnit: cur.dist, volUnit: cur.vol }, patch); });
  const [restoring, setRestoring] = useState(false);
  const [reset, setReset] = useState(false);
  const [ov, setOv] = useState(() => ({ kcal: "", protein: "", carbs: "", fat: "", water: "", ...(p.targetOverride || {}), ...(p.targetOverride?.water ? { water: String(waterOut(p.targetOverride.water, U)) } : {}) }));
  const copy = async () => { try { await navigator.clipboard.writeText(backupJSON(state)); toast({ text: "Backup copied. Paste it somewhere safe, like Notes." }); } catch (e) { toast({ text: "Clipboard blocked. Use Save backup file instead." }); } };
  const saveFile = async () => { const r = await saveBackupFile(state); if (r !== "cancelled") toast({ text: r === "shared" ? "Backup ready to save." : "Backup file downloaded." }); };
  const saveOv = () => {
    const o = {}; for (const k of ["kcal", "protein", "carbs", "fat", "water"]) { const v = parseFloat(ov[k]); if (ov[k] !== "" && !(v > 0)) return toast({ text: `${k} must be a positive number.` }); if (v > 0) o[k] = k === "water" ? Math.round(waterIn(v, U)) : v; }
    update((s) => { s.profile.targetOverride = Object.keys(o).length ? o : null; }); toast({ text: Object.keys(o).length ? "Custom targets saved." : "Using calculated targets." });
  };
  const standalone = typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone);
  return (
    <Overlay title="Settings" onBack={onBack}>
      <div className="card row" style={{ gap: 14 }}>
        <div className="avatar-pick" style={{ borderStyle: "solid" }}>{p.photo ? <img src={p.photo} alt="" /> : <Icon n="user" />}</div>
        <div style={{ flex: 1 }}><div className="h3">{p.name}</div><div className="tiny muted">{GOALS[p.goal].label} · {p.experience} · {p.daysPerWeek} days/week · {heightText(p.heightCm, U)} · {toDisp(p.weightKg, u)} {u}</div></div>
        <button className="btn ghost sm" onClick={onEdit}>Edit</button>
      </div>
      <AccountSettings sync={sync} onSignIn={onSignIn} />
      <div className="section">
        <div className="h2">Units</div>
        <div className="grid2">
          <button className={"btn " + (Object.entries(METRIC).every(([k, v]) => unitPrefs(p)[UKEY[k]] === v) ? "primary" : "ghost")} onClick={() => setUnits(METRIC)}>All metric</button>
          <button className={"btn " + (Object.entries(IMPERIAL).every(([k, v]) => unitPrefs(p)[UKEY[k]] === v) ? "primary" : "ghost")} onClick={() => setUnits(IMPERIAL)}>All imperial</button>
        </div>
        {[["units", "Weight", "w"], ["heightUnit", "Height", "h"], ["lenUnit", "Body measurements", "len"], ["distUnit", "Distance", "dist"], ["volUnit", "Water", "vol"]].map(([k, l, uk]) => (
          <div key={k} className="between" style={{ gap: 12 }}>
            <div className="h3" style={{ fontSize: 14.5 }}>{l}</div>
            <div style={{ width: 190 }}><Seg value={U[uk]} onChange={(v) => setUnits({ [k]: v })} options={UNIT_OPTS[uk]} /></div>
          </div>
        ))}
        <div className="tiny muted">Everything you've logged converts automatically. Food stays in grams and kcal.</div>
      </div>
      <div className="section">
        <div className="h2">Nutrition targets</div>
        <div className="small muted">Leave blank to use the calculated targets. Set these if a dietitian or doctor gave you numbers.</div>
        <div className="grid2">
          {[["kcal", "Calories"], ["protein", "Protein (g)"], ["carbs", "Carbs (g)"], ["fat", "Fat (g)"], ["water", `Water (${U.vol === "floz" ? "fl oz" : "ml"})`]].map(([k, l]) => <Field key={k} label={l}><input id={"ov-" + k} className="input" inputMode="decimal" value={ov[k] ?? ""} onChange={(e) => setOv({ ...ov, [k]: e.target.value })} /></Field>)}
        </div>
        <button className="btn ghost" onClick={saveOv}>Save targets</button>
      </div>
      <div className="section">
        <div className="h2">Your data</div>
        <div className="notice">{storable ? <><b style={{ color: "var(--tx)" }}>Saved on this phone.</b> Nothing is uploaded anywhere. Deleting the app {standalone ? "from your home screen" : "or clearing Safari data"} erases it, so save a backup every week or two.</> : <><b style={{ color: "var(--bad)" }}>This browser can't save data.</b> Private Browsing blocks storage. Open Fodder in a normal tab or from your home screen.</>}</div>
        <div className="grid2">
          <button className="btn primary" onClick={saveFile}><Icon n="download" s={16} /> Save backup</button>
          <button className="btn ghost" onClick={copy}><Icon n="copy" s={16} /> Copy backup</button>
        </div>
        <button className="btn ghost block" onClick={() => setRestoring(true)}><Icon n="upload" s={16} /> Restore a backup</button>
      </div>
      <div className="section">
        <div className="h2">About your rating</div>
        <div className="small muted">Ratings are calculated only from what you enter and log. Estimated attributes are marked and capped at 65; new cards stay provisional (max 64) until 3 workouts and 7 days. Rest days never lower your score, and training beyond your plan doesn't raise it. Fodder gives general fitness guidance, not medical advice.</div>
      </div>
      <div className="section"><button className="btn danger block" onClick={() => setReset(true)}><Icon n="trash" s={16} /> Reset all data</button></div>
      {restoring && <RestoreSheet onClose={() => setRestoring(false)} onRestore={(d) => { setRestoring(false); onRestore(d); }} />}
      {reset && (
        <Sheet title="Reset everything?" onClose={() => setReset(false)}>
          <div className="stack">
            <div className="small muted">Your profile, card, workouts, nutrition and history will be erased from this phone. Save a backup first if you might want it.</div>
            <div className="grid2"><button className="btn ghost" onClick={() => setReset(false)}>Cancel</button><button className="btn danger" onClick={onReset}>Erase</button></div>
          </div>
        </Sheet>
      )}
    </Overlay>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
