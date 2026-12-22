import { unitText, AB, GOALS, ATTRS, tierOf, nextTier, dayKey, addDays, weekStart, workoutStats, computePRs, streak, toDisp, focusAttribute, ATTR_TIPS, achievements, dayTotals, parseDay } from "./engine.js";
import { Icon, PlayerCard, Sheet, Bar, BarChart, LineChart, Overlay, useCountUp, Chips, Field } from "./ui.jsx";
const { useState } = React;

const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function Home({ state, r, lvl, actions }) {
  const p = state.profile;
  const u = p.units;
  const now = new Date();
  const h = now.getHours();
  const greet = h < 5 ? "Late session" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const ws = weekStart();
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(ws, i), k = dayKey(d);
    const trained = state.workouts.some((w) => dayKey(w.startedAt) === k) || state.cardio.some((c) => c.date === k);
    const rest = !trained && !!state.checkins[k];
    return { k, d, trained, rest, today: k === dayKey() };
  });
  const sessionsThisWeek = state.workouts.filter((w) => w.startedAt >= ws.getTime()).length;
  const volWeek = state.workouts.filter((w) => w.startedAt >= ws.getTime()).reduce((s, w) => s + workoutStats(w).volume, 0);
  const st = streak(state);
  const today = dayTotals(state.nutrition[dayKey()]);
  const t = r.targets;
  const prs = computePRs(state.workouts).slice(-3).reverse();
  const day = state.program?.days?.[state.nextDay % (state.program?.days.length || 1)];
  const nt = nextTier(r.ovr);
  const activity = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(new Date(), i - 6), k = dayKey(d);
    const mins = state.workouts.filter((w) => dayKey(w.startedAt) === k).reduce((s, w) => s + workoutStats(w).duration, 0) + state.cardio.filter((c) => c.date === k).reduce((s, c) => s + c.minutes, 0);
    return { label: d.toLocaleDateString(undefined, { weekday: "long" }), short: d.toLocaleDateString(undefined, { weekday: "narrow" }), y: mins };
  });
  const checkedIn = !!state.checkins[dayKey()];

  return (
    <div>
      <div className="topbar">
        <div>
          <div className="eyebrow">{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</div>
          <div className="h1">{greet}, {p.name.split(" ")[0]}</div>
        </div>
        <button className={"me-btn tier-" + (r ? tierOf(r.ovr).k : "bronze")} onClick={actions.openMe} aria-label="Your profile">
          {p.photo ? <img src={p.photo} alt="" /> : <span>{(p.name || "?")[0].toUpperCase()}</span>}
        </button>
      </div>

      <div className="card accent" style={{ padding: "18px 14px", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
        <PlayerCard r={r} profile={p} level={lvl.level} width={232} onClick={actions.openCard} />
        <div className="row wrap" style={{ justifyContent: "center", gap: 8 }}>
          <span className="pill p">{GOALS[p.goal].label}</span>
          <span className="pill">Level {lvl.level} · {lvl.toNext} XP to next</span>
        </div>
        <div className="small muted" style={{ textAlign: "center", maxWidth: 320 }}>
          {r.provisional ? r.provisionalWhy : nt ? `${nt.min - r.ovr} point${nt.min - r.ovr > 1 ? "s" : ""} to ${nt.name}. Biggest lever: ${ATTRS.find((a) => a.k === focusAttribute(r)?.k)?.name || "consistency"}.` : "Icon tier. Keep earning it."}
        </div>
        <button className="btn subtle" onClick={actions.openCard}>See how your rating is calculated <Icon n="right" s={16} /></button>
      </div>

      <div className="section">
        <div className="section-h"><div className="h2">Today</div><span className="small muted">{day ? `Day ${(state.nextDay % state.program.days.length) + 1} of ${state.program.days.length}` : ""}</span></div>
        {state.active ? (
          <div className="card accent between">
            <div><div className="h3">{state.active.name} in progress</div><div className="small muted">Started {new Date(state.active.startedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</div></div>
            <button className="btn primary sm" onClick={actions.resumeWorkout}>Resume</button>
          </div>
        ) : day ? (
          <div className="card stack" style={{ gap: 12 }}>
            <div className="between">
              <div><div className="disp" style={{ fontSize: 24, fontWeight: 700 }}>{day.name}</div><div className="small muted">{day.focus} · {day.exercises.length} exercises · ~{day.estMin} min</div></div>
              <Icon n="train" s={26} style={{ color: "var(--p)" }} />
            </div>
            <div className="small muted">{day.exercises.slice(0, 4).map((e) => e.name).join(" · ")}{day.exercises.length > 4 ? " …" : ""}</div>
            <button className="btn primary block" onClick={() => actions.startWorkout(state.nextDay % state.program.days.length)}><Icon n="bolt" s={18} /> Start workout</button>
          </div>
        ) : (
          <div className="card stack" style={{ gap: 10 }}>
            <div className="h3">No program yet</div>
            <div className="small muted">Build a plan from your profile, or start a blank session and log as you go.</div>
            <div className="grid2"><button className="btn primary" onClick={actions.openGenerator}>Build program</button><button className="btn ghost" onClick={() => actions.startWorkout(null)}>Blank workout</button></div>
          </div>
        )}
        {!checkedIn && (
          <button className="card tight between" onClick={actions.openCheckin} style={{ textAlign: "left" }}>
            <div className="row"><Icon n="moon" s={20} style={{ color: "var(--p2)" }} /><div><div className="h3">Daily recovery check-in</div><div className="tiny muted">Sleep, energy, soreness. Rest days count toward your streak.</div></div></div>
            <Icon n="right" s={18} />
          </button>
        )}
      </div>

      <div className="section">
        <div className="section-h"><div className="h2">This week</div><span className="small muted num">{sessionsThisWeek}/{p.daysPerWeek} sessions</span></div>
        <MonthStrip state={state} onOpen={actions.openYears} />
        <div className="dots">{week.map((d) => <i key={d.k} className={(d.trained ? "on" : d.rest ? "rest" : "") + (d.today ? " today" : "")} title={d.trained ? "Trained" : d.rest ? "Rest day logged" : ""}>{d.d.toLocaleDateString(undefined, { weekday: "narrow" })}</i>)}</div>
        <div className="grid2">
          <div className="card tight tile"><div className="v num">{st}<span className="small muted" style={{ fontFamily: "var(--fb)", marginLeft: 4 }}>day{st === 1 ? "" : "s"}</span></div><div className="l">Streak (training + logged rest)</div></div>
          <div className="card tight tile"><div className="v num">{toDisp(volWeek, u).toLocaleString()}<span className="small muted" style={{ fontFamily: "var(--fb)", marginLeft: 4 }}>{u}</span></div><div className="l">Volume this week</div></div>
          <button className="card tight tile" style={{ textAlign: "left" }} onClick={actions.goNutrition}>
            <div className="v num">{Math.round(today.kcal)}<span className="small muted" style={{ fontFamily: "var(--fb)" }}> / {t?.kcal ?? "–"}</span></div><div className="l" style={{ marginBottom: 8 }}>Calories today</div><Bar v={today.kcal} max={t?.kcal || 1} over />
          </button>
          <button className="card tight tile" style={{ textAlign: "left" }} onClick={actions.goNutrition}>
            <div className="v num">{Math.round(today.protein)}<span className="small muted" style={{ fontFamily: "var(--fb)" }}> / {t?.protein ?? "–"} g</span></div><div className="l" style={{ marginBottom: 8 }}>Protein today</div><Bar v={today.protein} max={t?.protein || 1} />
          </button>
        </div>
        <div className="card">
          <div className="between" style={{ marginBottom: 4 }}><div className="h3">Activity, last 7 days</div><span className="tiny muted">minutes</span></div>
          {activity.some((a) => a.y > 0) ? <BarChart data={activity} unit=" min" height={110} /> : <div className="empty small">No sessions in the last 7 days yet. Finished workouts and cardio show up here.</div>}
        </div>
      </div>

      <div className="section">
        <div className="section-h"><div className="h2">Recent PRs</div></div>
        <div className="card tight">
          {prs.length ? (
            <div className="list">{prs.map((x, i) => (
              <div className="li" key={i}>
                <Icon n="trophy" s={20} style={{ color: "var(--p2)" }} />
                <div style={{ flex: 1 }}><div className="h3">{x.name}</div><div className="tiny muted">{fmtDate(x.t)} · {x.kind === "reps" ? `${x.r} reps` : `${toDisp(x.w, u)} ${u} × ${x.r} (est. 1RM ${toDisp(x.value, u)} ${u})`}</div></div>
              </div>
            ))}</div>
          ) : <div className="empty small"><Icon n="trophy" s={26} />No personal records yet. Repeat an exercise and beat your previous best to set one.</div>}
        </div>
      </div>
    </div>
  );
}

export function MonthStrip({ state, onOpen }) {
  const now = new Date();
  const set = new Set([...state.workouts.map((w) => dayKey(w.startedAt)), ...state.cardio.map((c) => c.date)]);
  const pre = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-`;
  let n = 0; for (const k of set) if (k.startsWith(pre)) n++;
  return (
    <button className="card tight between" onClick={onOpen}>
      <div className="row"><Icon n="calendar" s={20} style={{ color: "var(--p2)" }} /><div style={{ textAlign: "left" }}><div className="h3 num">{n} of {now.getDate()} days trained in {now.toLocaleDateString(undefined, { month: "long" })}</div><div className="tiny muted">See your gym years</div></div></div>
      <Icon n="right" s={18} />
    </button>
  );
}

export function CheckinSheet({ existing, onSave, onClose }) {
  const [c, setC] = useState(existing || { sleep: "", energy: 3, soreness: 2 });
  const [err, setErr] = useState("");
  const save = () => {
    const s = c.sleep === "" || c.sleep == null ? null : +c.sleep;
    if (s != null && !(s >= 0 && s <= 16)) return setErr("Sleep should be 0–16 hours.");
    onSave({ ...c, sleep: s });
  };
  return (
    <Sheet title="Recovery check-in" onClose={onClose} action={{ label: "Save", onClick: save }}>
      <div className="stack" style={{ gap: 16 }}>
        <Field label="Hours slept last night" error={err}><input id="ck-sleep" className="input" inputMode="decimal" value={c.sleep ?? ""} onChange={(e) => setC({ ...c, sleep: e.target.value })} placeholder="e.g. 7.5" /></Field>
        <Field label="Energy"><Chips value={c.energy} onChange={(v) => setC({ ...c, energy: v })} options={[[1, "1 Drained"], [2, "2"], [3, "3"], [4, "4"], [5, "5 Great"]]} /></Field>
        <Field label="Muscle soreness"><Chips value={c.soreness} onChange={(v) => setC({ ...c, soreness: v })} options={[[1, "1 None"], [2, "2"], [3, "3"], [4, "4"], [5, "5 Very sore"]]} /></Field>
        <div className="notice">Low energy or high soreness makes Fodder hold your loads instead of suggesting increases. Sharp or lingering pain is a reason to see a professional, not to push through.</div>
        <button className="btn primary block" onClick={save}>Save check-in</button>
      </div>
    </Sheet>
  );
}

export function RateUp({ from, to, r, profile, level, intro, onClose }) {
  const v = useCountUp(from, to);
  const fromT = tierOf(from), toT = tierOf(to);
  return (
    <div className="rateup" role="dialog" aria-label="Rating update">
      <div className="eyebrow" style={{ color: "var(--p2)" }}>{intro ? "Your card is ready" : "Rating earned"}</div>
      <PlayerCard r={r} profile={profile} level={level} width={250} ovrOverride={v} />
      {intro ? (
        <div style={{ textAlign: "center", maxWidth: 320 }}>
          <div className="h2">Provisional {to}</div>
          <div className="small muted" style={{ marginTop: 6 }}>Built from your onboarding answers. Starred attributes are estimates. Log 3 workouts over your first week to unlock your measured rating.</div>
        </div>
      ) : (
        <div style={{ textAlign: "center" }}>
          <div className="delta num">+{to - from}</div>
          {toT.k !== fromT.k && <div className="h2" style={{ marginTop: 4 }}>Promoted to {toT.name}</div>}
        </div>
      )}
      <button className="btn primary" style={{ minWidth: 200 }} onClick={onClose}>Continue</button>
    </div>
  );
}

export function PlayerPage({ state, r, lvl, onBack }) {
  const p = state.profile;
  const [open, setOpen] = useState(null);
  const nt = nextTier(r.ovr);
  const hist = state.ratingHistory || [];
  const changes = [];
  for (let i = hist.length - 1; i > 0 && changes.length < 6; i--) { const d = hist[i].ovr - hist[i - 1].ovr; if (d) changes.push({ date: hist[i].date, d, ovr: hist[i].ovr }); }
  const ach = achievements(state);
  const focus = focusAttribute(r);
  const W = r.weights;
  return (
    <Overlay title="Player card" onBack={onBack}>
      <div className="pc-wrap" style={{ margin: "4px 0 16px" }}><PlayerCard r={r} profile={p} level={lvl.level} width={280} /></div>
      <div className="grid3">
        <div className="card tight tile"><div className="v num">{r.ovr}</div><div className="l">Overall</div></div>
        <div className="card tight tile"><div className="v" style={{ fontSize: 22 }}>{r.tier.name}</div><div className="l">Rarity</div></div>
        <div className="card tight tile"><div className="v num">{lvl.level}</div><div className="l">Level</div></div>
      </div>
      <div className="card" style={{ marginTop: 10 }}>
        <div className="between"><div className="h3">{r.archetype}</div><span className="pill p">Archetype</span></div>
        <div className="small muted" style={{ marginTop: 6 }}>{r.provisional ? "Every card starts as a Prospect. Your archetype is set by your two strongest measured attributes once the rating is no longer provisional." : "Set by your strongest attributes. It changes as your profile evolves."}</div>
      </div>
      <div className="card accent" style={{ marginTop: 10 }}>
        <div className="eyebrow">Next milestone</div>
        {nt ? (
          <>
            <div className="h3" style={{ marginTop: 4 }}>{nt.name} at {nt.min} · {nt.min - r.ovr} to go</div>
            <div style={{ margin: "10px 0" }}><Bar v={r.ovr - r.tier.min} max={nt.min - r.tier.min} /></div>
            {r.provisional && <div className="small muted" style={{ marginBottom: 6 }}>{r.provisionalWhy}</div>}
            {focus && <div className="small muted">Fastest route: <b style={{ color: "var(--tx)" }}>{ATTRS.find((a) => a.k === focus.k).name}</b> is worth {Math.round(focus.w * 100)}% of your overall. {ATTR_TIPS[focus.k]}</div>}
          </>
        ) : <div className="h3" style={{ marginTop: 4 }}>Icon tier reached. Hold it with consistent training.</div>}
      </div>

      <div className="section">
        <div className="section-h"><div className="h2">Attributes</div><span className="tiny muted">Tap for the math</span></div>
        <div className="card tight">
          <div className="list">
            {ATTRS.map((a) => {
              const x = r.attrs[a.k];
              return (
                <div key={a.k}>
                  <button className="attr" style={{ width: "100%", textAlign: "left" }} onClick={() => setOpen(open === a.k ? null : a.k)} aria-expanded={open === a.k}>
                    <div className="k">{a.ab}</div>
                    <div>
                      <div className="between"><span className="h3">{a.name}</span><span className={"pill " + (x.status === "measured" ? "good" : x.status === "partial" ? "warn" : "")}>{x.status}</span></div>
                      <div style={{ marginTop: 6 }}><Bar v={x.v} max={99} /></div>
                      <div className="tiny muted" style={{ marginTop: 4 }}>{Math.round(W[a.k] * 100)}% weight · adds {(W[a.k] * x.v).toFixed(1)} to overall</div>
                    </div>
                    <div className="v num">{x.v}</div>
                  </button>
                  {open === a.k && (
                    <div className="notice" style={{ margin: "0 0 12px" }}>
                      {x.lines.map((l, i) => <div key={i} style={{ marginBottom: 4 }}>{unitText(l, state.profile)}</div>)}
                      <div style={{ marginTop: 6, color: "var(--p2)" }}>To improve: {ATTR_TIPS[a.k]}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="notice">
          Overall = {Object.entries(W).sort((a, b) => b[1] - a[1]).map(([k, w]) => `${Math.round(w * 100)}% ${AB[k]}`).join(" + ")} for {GOALS[p.goal].label.toLowerCase()}. Weighted total {r.raw.toFixed(1)}{r.provisional ? `, capped at 64 while provisional` : ""}. Estimated attributes are capped at 65. {Math.round(r.measuredShare * 100)}% of your rating comes from measured data.
        </div>
      </div>

      <div className="section">
        <div className="h2">Rating history</div>
        <div className="card"><LineChart data={hist.map((h) => ({ x: h.date, y: h.ovr }))} fmtX={(d) => fmtDate(parseDay(d))} empty="Your rating history builds one point per day as you log activity." /></div>
        {changes.length > 0 && (
          <div className="card tight"><div className="list">{changes.map((c, i) => (
            <div className="li" key={i}><span className={"pill " + (c.d > 0 ? "good" : "bad")}>{c.d > 0 ? "+" : ""}{c.d}</span><div style={{ flex: 1 }} className="small">Rating {c.ovr}</div><span className="tiny muted">{fmtDate(parseDay(c.date))}</span></div>
          ))}</div></div>
        )}
      </div>

      <div className="section">
        <div className="section-h"><div className="h2">Achievements</div><span className="small muted">{ach.filter((a) => a.done).length}/{ach.length}</span></div>
        <div className="grid3">
          {ach.map((a) => (
            <div key={a.k} className={"badge " + (a.done ? "on" : "off")} title={a.desc}>
              <div className="ic"><Icon n={a.done ? "star" : "lock"} s={20} /></div>
              <div className="n">{a.name}</div>
              <div className="tiny muted">{a.done ? (a.at ? fmtDate(a.at) : "Unlocked") : `${Math.round(a.prog[0])}/${a.prog[1]}`}</div>
            </div>
          ))}
        </div>
        <div className="tiny muted">Every badge unlocks from logged activity only.</div>
      </div>
    </Overlay>
  );
}
