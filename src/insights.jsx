// Insights: an offline coach. Every line comes from the rating engine and your logged data.
import { ATTRS, ATTR_TIPS, GOALS, focusAttribute, nextTier, suggestion, unitText, toDisp, dayKey, addDays, weekStart, parseDay, computePRs, activityDays, dayTotals, latestWeight, daysBetween } from "./engine.js";
import { weekAgg } from "./progress.jsx";
import { SUG_PILL, restFmt } from "./train.jsx";
import { Icon, Bar } from "./ui.jsx";

export function buildAlerts(state, r) {
  const out = [];
  const now = new Date();
  const p = state.profile;
  const t = r.targets;
  // pain
  const pain = state.workouts.filter((w) => w.pain && now - w.startedAt <= 14 * 864e5);
  if (pain.length) out.push({ tone: "bad", icon: "alert", title: "Pain reported recently", text: `You flagged pain in ${pain.length} session${pain.length > 1 ? "s" : ""} in the last two weeks. Loads are being held on those exercises. If it's sharp, lingering or getting worse, stop that movement and see a doctor or physiotherapist.` });
  // rest days
  const act = activityDays(state);
  let run = 0;
  for (let i = 0; i < 14; i++) { if (act.has(dayKey(addDays(now, -i)))) run++; else break; }
  if (run >= 6) out.push({ tone: "warn", icon: "moon", title: `${run} days in a row without rest`, text: "Muscle is built during recovery. Take a full rest day soon; logging a recovery check-in keeps your streak alive." });
  const wk = state.workouts.filter((w) => now - w.startedAt <= 7 * 864e5).length;
  if (wk > (p.daysPerWeek || 3) + 2) out.push({ tone: "warn", icon: "flame", title: "Training well above your plan", text: `${wk} sessions in the last 7 days against a plan of ${p.daysPerWeek}. Extra sessions don't raise your rating, and they cost Recovery.` });
  // long gap
  const lastW = Math.max(0, ...state.workouts.map((w) => w.startedAt), ...state.cardio.map((c) => parseDay(c.date).getTime()));
  if (lastW && now - lastW > 5 * 864e5) out.push({ tone: "warn", icon: "calendar", title: `${Math.floor((now - lastW) / 864e5)} days since your last session`, text: "Consistency carries a big share of your rating. Even a short session today counts toward your weekly target." });
  // nutrition
  const days = [];
  for (let i = 1; i <= 7; i++) { const d = state.nutrition[dayKey(addDays(now, -i))]; if (d?.meals?.length) days.push(dayTotals(d)); }
  if (t && days.length >= 3) {
    const prot = days.reduce((s, d) => s + d.protein, 0) / days.length;
    const kcal = days.reduce((s, d) => s + d.kcal, 0) / days.length;
    if (prot < t.protein * 0.75) out.push({ tone: "warn", icon: "nutrition", title: "Protein is running low", text: `You've averaged ${Math.round(prot)} g a day against ${t.protein} g. Add a protein source to each meal: Greek yogurt, eggs, chicken, tofu or a shake.` });
    if (kcal < t.kcal * 0.75) out.push({ tone: "warn", icon: "nutrition", title: "Eating well under target", text: `About ${Math.round(kcal)} kcal a day against ${t.kcal}. Big deficits stall training and recovery. Make sure you're logging everything, and eat closer to target.` });
    else if (kcal > t.kcal * 1.2) out.push({ tone: "warn", icon: "nutrition", title: "Eating well over target", text: `About ${Math.round(kcal)} kcal a day against ${t.kcal}. Pull back toward target to keep weight change steady.` });
  }
  // check-ins
  let lastCk = null;
  for (let i = 0; i < 30; i++) if (state.checkins[dayKey(addDays(now, -i))]) { lastCk = i; break; }
  if (lastCk == null || lastCk >= 3) out.push({ tone: "info", icon: "moon", title: "No recent recovery check-ins", text: "A 10-second check-in (sleep, energy, soreness) measures your REC attribute and stops Fodder suggesting increases on rough days." });
  // weigh-in
  if (p.targetWeightKg) {
    const lastB = [...state.body].filter((b) => b.weightKg).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (!lastB || daysBetween(parseDay(lastB.date), now) >= 10) out.push({ tone: "info", icon: "scale", title: "Time for a weigh-in", text: "You have a target weight set. Weighing in about weekly lets Progress score your trend." });
  }
  return out;
}

export function Insights({ state, r, lvl, actions }) {
  const p = state.profile, u = p.units;
  const f = focusAttribute(r);
  const weakest = Object.entries(r.attrs).sort((a, b) => a[1].v - b[1].v)[0];
  const nt = nextTier(r.ovr);
  const prog = state.program;
  const di = prog ? state.nextDay % prog.days.length : null;
  const day = prog ? prog.days[di] : null;
  const ws = weekStart();
  const wk = weekAgg(state, ws);
  const prsWeek = computePRs(state.workouts).filter((x) => x.t >= ws.getTime());
  const alerts = buildAlerts(state, r);
  const t = r.targets;
  const weightNow = latestWeight(state);
  const attrName = (k) => ATTRS.find((a) => a.k === k)?.name;

  return (
    <div>
      <div className="topbar">
        <div><div className="eyebrow">Coach</div><div className="h1">Insights</div></div>
        <button className="iconbtn" onClick={actions.openCard} aria-label="Open player card"><Icon n="star" s={20} /></button>
      </div>

      <div className="card accent stack" style={{ gap: 10 }}>
        <div className="between"><div className="eyebrow" style={{ color: "var(--p2)" }}>Your focus</div><span className="pill p">{r.ovr} {r.tier.name}</span></div>
        {f ? (
          <>
            <div className="h2" style={{ textTransform: "none", fontSize: 24 }}>Raise {attrName(f.k)}</div>
            <div className="small muted">{attrName(f.k)} is {r.attrs[f.k].v} and worth {Math.round(f.w * 100)}% of your overall for {GOALS[p.goal].label.toLowerCase()}, so it moves your rating fastest. Every 5 points adds about {(f.w * 5).toFixed(1)} to your overall.</div>
            <div className="notice" style={{ borderStyle: "solid" }}>{ATTR_TIPS[f.k]}</div>
          </>
        ) : <div className="small muted">Every attribute is near the top. Keep doing what you're doing.</div>}
        {nt && <div><div className="between tiny muted" style={{ marginBottom: 4 }}><span>{r.ovr - r.tier.min} into {r.tier.name}</span><span>{nt.min - r.ovr} to {nt.name}</span></div><Bar v={r.ovr - r.tier.min} max={nt.min - r.tier.min} /></div>}
        {r.provisional && <div className="tiny muted">{r.provisionalWhy}</div>}
        {weakest && weakest[0] !== f?.k && <div className="small"><b>Weakest attribute:</b> <span className="muted">{attrName(weakest[0])} {weakest[1].v}. {weakest[1].lines[0]}</span></div>}
      </div>

      <div className="section">
        <div className="section-h"><div className="h2">Next workout</div>{day && <span className="small muted">{day.name}</span>}</div>
        {day ? (
          <div className="card tight">
            <div className="list">
              {day.exercises.map((ex) => {
                const s = suggestion(state, ex.name, ex);
                const pill = SUG_PILL[s.type];
                return (
                  <div key={ex.id} className="li" style={{ alignItems: "flex-start" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="between"><div className="h3">{ex.name}</div>{pill && <span className={"pill " + pill[0]}>{pill[1]}</span>}</div>
                      <div className="tiny muted">{ex.sets} × {ex.repLow}–{ex.repHigh} · rest {restFmt(ex.rest)}{s.w > 0 && pill ? ` · aim for ${toDisp(s.w, u)} ${u}` : ""}</div>
                      <div className="tiny" style={{ color: "var(--tx2)", marginTop: 3 }}>{unitText(s.text, u)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <button className="btn primary block" style={{ marginTop: 8 }} disabled={!!state.active} onClick={() => actions.startWorkout(di)}><Icon n="bolt" s={18} /> Start {day.name}</button>
          </div>
        ) : (
          <div className="card empty"><Icon n="train" s={28} />Build a program and this shows exactly what to lift next time, based on your last sessions.<button className="btn primary sm" onClick={actions.openGenerator}>Build program</button></div>
        )}
      </div>

      <div className="section">
        <div className="section-h"><div className="h2">This week</div><span className="small muted">since {ws.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span></div>
        <div className="card stack" style={{ gap: 12 }}>
          <Meter label="Sessions" v={wk.sessions} max={p.daysPerWeek} text={`${wk.sessions} / ${p.daysPerWeek}`} />
          <Meter label="Cardio" v={wk.cardio} max={150} text={`${Math.round(wk.cardio)} / 150 min`} />
          {t && <Meter label="Avg protein" v={wk.protein || 0} max={t.protein} text={wk.protein != null ? `${Math.round(wk.protein)} / ${t.protein} g` : "not logged"} />}
          {t && <Meter label="Avg calories" v={wk.kcal || 0} max={t.kcal} text={wk.kcal != null ? `${Math.round(wk.kcal)} / ${t.kcal}` : "not logged"} />}
          <div className="kv small"><span>Average sleep</span><span className="num">{wk.sleep != null ? `${wk.sleep.toFixed(1)} h` : "no check-ins"}</span></div>
          <div className="kv small"><span>Personal records</span><span className="num">{prsWeek.length ? prsWeek.map((x) => x.name).slice(0, 2).join(", ") + (prsWeek.length > 2 ? ` +${prsWeek.length - 2}` : "") : "none yet"}</span></div>
          {p.targetWeightKg && weightNow && <div className="kv small"><span>Weight vs target</span><span className="num">{toDisp(weightNow, u)} → {toDisp(p.targetWeightKg, u)} {u}</span></div>}
        </div>
      </div>

      <div className="section">
        <div className="section-h"><div className="h2">Heads up</div><span className="small muted">{alerts.length || "All clear"}</span></div>
        <div className="card tight">
          {alerts.length ? (
            <div className="list">{alerts.map((a, i) => (
              <div key={i} className={"ins " + a.tone}>
                <div className="ic"><Icon n={a.icon} s={16} /></div>
                <div><div className="h3">{a.title}</div><div className="small muted" style={{ marginTop: 2 }}>{a.text}</div></div>
              </div>
            ))}</div>
          ) : <div className="ins good"><div className="ic"><Icon n="check" s={16} /></div><div><div className="h3">Nothing to flag</div><div className="small muted">Training load, rest, nutrition and recovery all look on track.</div></div></div>}
        </div>
      </div>

      <div className="section">
        <div className="h2">Attributes at a glance</div>
        <div className="card tight">
          <div className="list">
            {ATTRS.map((a) => {
              const x = r.attrs[a.k];
              return (
                <button key={a.k} className="li" style={{ width: "100%", textAlign: "left" }} onClick={actions.openCard}>
                  <div className="disp" style={{ width: 38, fontWeight: 800, color: "var(--p2)", fontSize: 17 }}>{a.ab}</div>
                  <div style={{ flex: 1 }}><Bar v={x.v} max={99} /></div>
                  <div className="disp num" style={{ width: 28, textAlign: "right", fontWeight: 800, fontSize: 18 }}>{x.v}</div>
                  <span className={"pill " + (x.status === "measured" ? "good" : x.status === "partial" ? "warn" : "")} style={{ width: 74, justifyContent: "center" }}>{x.status}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="tiny muted">Tap any attribute for the exact maths. Fodder gives general fitness guidance, not medical advice.</div>
      </div>
    </div>
  );
}

function Meter({ label, v, max, text }) {
  return (
    <div className="meter">
      <span className="small muted">{label}</span>
      <span className="small num">{text}</span>
      <div style={{ gridColumn: "1 / -1" }}><Bar v={v} max={max || 1} /></div>
    </div>
  );
}
