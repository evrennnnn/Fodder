import { ATTRS, weekStart, addDays, dayKey, parseDay, workoutStats, exerciseHistory, computePRs, toDisp, fromDisp, uid, dayTotals, round } from "./engine.js";
import { Icon, Seg, LineChart, BarChart, Field, Sheet, Chips } from "./ui.jsx";
const { useState, useMemo } = React;

const fmtD = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const MEAS = [["waist", "Waist"], ["chest", "Chest"], ["arm", "Arm"], ["hips", "Hips"], ["thigh", "Thigh"]];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function weekAgg(state, ws) {
  const a = ws.getTime(), b = addDays(ws, 7).getTime();
  const w = state.workouts.filter((x) => x.startedAt >= a && x.startedAt < b);
  const st = w.map(workoutStats);
  const cardio = state.cardio.filter((c) => { const t = parseDay(c.date).getTime(); return t >= a && t < b; });
  const nut = [], sleep = [];
  for (let i = 0; i < 7; i++) {
    const k = dayKey(addDays(ws, i));
    const t = dayTotals(state.nutrition[k]);
    if (state.nutrition[k]?.meals?.length) nut.push(t);
    if (state.checkins[k]?.sleep) sleep.push(state.checkins[k].sleep);
  }
  const avg = (arr) => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : null);
  return {
    sessions: w.length, sets: st.reduce((s, x) => s + x.sets, 0), volume: st.reduce((s, x) => s + x.volume, 0),
    minutes: avg(st.map((x) => x.duration)), cardio: cardio.reduce((s, c) => s + c.minutes, 0),
    kcal: avg(nut.map((t) => t.kcal)), protein: avg(nut.map((t) => t.protein)), sleep: avg(sleep), nutDays: nut.length,
  };
}

export function Progress({ state, actions }) {
  const [tab, setTab] = useState(actions.progressTab || "overview");
  return (
    <div>
      <div className="topbar"><div><div className="eyebrow">Progress</div><div className="h1">Your numbers</div></div>
        <button className="iconbtn" onClick={actions.openBody} aria-label="Add body measurement"><Icon n="scale" s={20} /></button></div>
      <Seg value={tab} onChange={setTab} options={[["overview", "Overview"], ["years", "Years"], ["lifts", "Lifts"], ["body", "Body"], ["rating", "Rating"]]} />
      <div style={{ marginTop: 14 }}>
        {tab === "overview" && <Overview state={state} />}
        {tab === "years" && <GymYears state={state} />}
        {tab === "lifts" && <Lifts state={state} />}
        {tab === "body" && <Body state={state} actions={actions} />}
        {tab === "rating" && <RatingTab state={state} />}
      </div>
    </div>
  );
}

function Overview({ state }) {
  const u = state.profile.units;
  const [cmp, setCmp] = useState(1);
  const ws = weekStart();
  const cur = weekAgg(state, ws), prev = weekAgg(state, addDays(ws, -7 * cmp));
  const weeks = Array.from({ length: 8 }, (_, i) => { const s = addDays(ws, -7 * (7 - i)); return { s, ...weekAgg(state, s) }; });
  const prs = computePRs(state.workouts).reverse();
  const row = (label, a, b, f = (x) => Math.round(x).toLocaleString(), good = 1) => {
    const d = a != null && b != null ? a - b : null;
    return (
      <div className="kv" key={label}>
        <span>{label}</span>
        <span className="num" style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
          <span className="muted tiny">{b == null ? "–" : f(b)}</span>
          <b>{a == null ? "–" : f(a)}</b>
          <span className="tiny" style={{ minWidth: 48, textAlign: "right", color: d == null || Math.abs(d) < 1e-9 ? "var(--tx3)" : d * good > 0 ? "var(--good)" : "var(--warn)" }}>{d == null ? "" : (d > 0 ? "+" : "") + f(d)}</span>
        </span>
      </div>
    );
  };
  const anyData = state.workouts.length || state.cardio.length || Object.keys(state.nutrition).length;
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="card">
        <div className="between" style={{ marginBottom: 8 }}><div className="h3">This week vs</div><Chips value={cmp} onChange={setCmp} options={[[1, "Last week"], [4, "4 weeks ago"]]} /></div>
        {anyData ? (
          <div>
            <div className="kv tiny muted" style={{ paddingTop: 0 }}><span /><span style={{ display: "flex", gap: 10 }}><span>Then</span><span>Now</span><span style={{ minWidth: 48, textAlign: "right" }}>Change</span></span></div>
            {row("Sessions", cur.sessions, prev.sessions)}
            {row("Working sets", cur.sets, prev.sets)}
            {row(`Volume (${u})`, toDisp(cur.volume, u), toDisp(prev.volume, u))}
            {row("Cardio minutes", cur.cardio, prev.cardio)}
            {row("Avg calories", cur.kcal, prev.kcal, undefined, 0)}
            {row("Avg protein (g)", cur.protein, prev.protein)}
            {row("Avg sleep (h)", cur.sleep, prev.sleep, (x) => x.toFixed(1))}
          </div>
        ) : <div className="empty small">Log a workout, cardio or food and this comparison fills in. Nothing is estimated here.</div>}
      </div>
      <div className="card">
        <div className="h3">Training frequency</div><div className="tiny muted">Sessions per week · dashed line = your target of {state.profile.daysPerWeek}</div>
        <BarChart data={weeks.map((w) => ({ label: `Week of ${fmtD(w.s)}`, short: fmtD(w.s).split(" ")[1], y: w.sessions }))} target={state.profile.daysPerWeek} height={120} />
      </div>
      <div className="card">
        <div className="h3">Weekly volume</div><div className="tiny muted">Weight × reps across completed sets ({u})</div>
        <BarChart data={weeks.map((w) => ({ label: `Week of ${fmtD(w.s)}`, short: fmtD(w.s).split(" ")[1], y: toDisp(w.volume, u) }))} unit={" " + u} height={120} />
      </div>
      <div className="card tight">
        <div className="h3" style={{ padding: "4px 0" }}>Personal records</div>
        {prs.length ? <div className="list">{prs.slice(0, 12).map((x, i) => (
          <div key={i} className="li"><Icon n="trophy" s={18} style={{ color: "var(--p2)" }} /><div style={{ flex: 1 }}><div className="h3">{x.name}</div><div className="tiny muted">{x.kind === "reps" ? `${x.r} reps (was ${x.prev})` : `${toDisp(x.w, u)} ${u} × ${x.r} · est. 1RM ${toDisp(x.value, u)} (was ${toDisp(x.prev, u)})`}</div></div><span className="tiny muted">{fmtD(x.t)}</span></div>
        ))}</div> : <div className="empty small">Records appear when you beat a previous session of the same exercise.</div>}
      </div>
    </div>
  );
}

function Lifts({ state }) {
  const u = state.profile.units;
  const hist = useMemo(() => exerciseHistory(state.workouts), [state.workouts]);
  const names = Object.keys(hist).sort((a, b) => hist[b].length - hist[a].length);
  const [sel, setSel] = useState(names[0]);
  const [metric, setMetric] = useState("e1rm");
  if (!names.length) return <div className="card empty"><Icon n="progress" s={30} />Strength charts appear once you've logged an exercise. Every point is a real session.</div>;
  const name = hist[sel] ? sel : names[0];
  const h = hist[name];
  const bw = h.every((x) => !x.top);
  const data = h.map((x) => ({ x: x.t, y: bw ? x.maxReps : metric === "e1rm" ? toDisp(x.e1rm, u) : metric === "top" ? toDisp(x.top, u) : toDisp(x.sets.reduce((s, y) => s + (y.w || 0) * y.r, 0), u), note: x.sets.map((s) => `${toDisp(s.w || 0, u)}×${s.r}`).join(" ") }));
  const first = h[0], last = h[h.length - 1];
  const change = bw ? last.maxReps - first.maxReps : last.e1rm - first.e1rm;
  return (
    <div className="stack" style={{ gap: 12 }}>
      <Field label="Exercise">
        <select id="lift-sel" className="input" value={name} onChange={(e) => setSel(e.target.value)}>
          {names.map((n) => <option key={n} value={n}>{n} ({hist[n].length})</option>)}
        </select>
      </Field>
      {!bw && <Seg value={metric} onChange={setMetric} options={[["e1rm", "Est. 1RM"], ["top", "Top weight"], ["vol", "Volume"]]} />}
      <div className="card"><LineChart data={data} unit={bw ? " reps" : " " + u} fmtX={fmtD} empty="Log this exercise in at least two sessions to see a trend." /></div>
      <div className="grid3">
        <div className="card tight tile"><div className="v num">{h.length}</div><div className="l">Sessions</div></div>
        <div className="card tight tile"><div className="v num">{bw ? Math.max(...h.map((x) => x.maxReps)) : toDisp(Math.max(...h.map((x) => x.e1rm)), u)}</div><div className="l">{bw ? "Best reps" : `Best e1RM (${u})`}</div></div>
        <div className="card tight tile"><div className="v num" style={{ color: change > 0 ? "var(--good)" : "var(--tx)" }}>{h.length > 1 ? (change > 0 ? "+" : "") + (bw ? change : toDisp(change, u)) : "–"}</div><div className="l">Since first</div></div>
      </div>
      <div className="tiny muted">Estimated 1RM uses the Epley formula (weight × (1 + reps/30)) on your best set each session. Sets above 15 reps are capped for accuracy.</div>
    </div>
  );
}

function Body({ state, actions }) {
  const u = state.profile.units;
  const [m, setM] = useState("waist");
  const body = [...state.body].sort((a, b) => (a.date < b.date ? -1 : 1));
  const weights = body.filter((b) => b.weightKg).map((b) => ({ x: b.date, y: toDisp(b.weightKg, u) }));
  const ms = body.filter((b) => b[m]).map((b) => ({ x: b.date, y: u === "lb" ? round(b[m] / 2.54, 0.1) : b[m] }));
  const lenU = u === "lb" ? "in" : "cm";
  return (
    <div className="stack" style={{ gap: 12 }}>
      <button className="btn primary block" onClick={actions.openBody}><Icon n="plus" s={18} /> Add weigh-in or measurements</button>
      <div className="card">
        <div className="between"><div className="h3">Body weight</div>{state.profile.targetWeightKg && <span className="pill p">Target {toDisp(state.profile.targetWeightKg, u)} {u}</span>}</div>
        <LineChart data={weights} unit={" " + u} fmtX={(d) => fmtD(parseDay(d))} empty={weights.length === 1 ? "One weigh-in logged. Add another to see the trend." : "No weigh-ins yet. Your onboarding weight isn't plotted, because history starts when you log it."} />
      </div>
      <div className="card">
        <div className="h3" style={{ marginBottom: 8 }}>Measurements</div>
        <Chips value={m} onChange={setM} options={MEAS} />
        <div style={{ marginTop: 8 }}><LineChart data={ms} unit={" " + lenU} fmtX={(d) => fmtD(parseDay(d))} empty={`Log ${m} at least twice to chart it.`} /></div>
      </div>
      {body.length > 0 && (
        <div className="card tight"><div className="list">{[...body].reverse().slice(0, 20).map((b) => (
          <div className="li" key={b.id}>
            <div style={{ flex: 1 }}><div className="h3">{fmtD(parseDay(b.date))}</div><div className="tiny muted">{[b.weightKg && `${toDisp(b.weightKg, u)} ${u}`, ...MEAS.filter(([k]) => b[k]).map(([k, l]) => `${l} ${u === "lb" ? round(b[k] / 2.54, 0.1) : b[k]} ${lenU}`)].filter(Boolean).join(" · ")}</div></div>
            <button className="iconbtn sm" onClick={() => actions.deleteBody(b.id)} aria-label="Delete entry"><Icon n="trash" s={16} /></button>
          </div>
        ))}</div></div>
      )}
    </div>
  );
}

export function BodySheet({ units, onSave, onClose }) {
  const lenU = units === "lb" ? "in" : "cm";
  const [f, setF] = useState({ date: dayKey(), w: "", waist: "", chest: "", arm: "", hips: "", thigh: "" });
  const [err, setErr] = useState("");
  const save = () => {
    const out = { id: uid(), date: f.date };
    if (f.w !== "") { const w = fromDisp(f.w, units); if (!(w >= 30 && w <= 300)) return setErr("Weight looks off."); out.weightKg = w; }
    for (const [k] of MEAS) if (f[k] !== "") { const v = parseFloat(f[k]) * (units === "lb" ? 2.54 : 1); if (!(v >= 10 && v <= 250)) return setErr(`${k} looks off.`); out[k] = round(v, 0.1); }
    if (Object.keys(out).length <= 2) return setErr("Enter at least one value.");
    if (f.date > dayKey()) return setErr("Date can't be in the future.");
    onSave(out);
  };
  return (
    <Sheet title="Body check-in" onClose={onClose} action={{ label: "Save", onClick: save }}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="grid2">
          <Field label="Date"><input id="b-date" type="date" className="input" value={f.date} max={dayKey()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={`Weight (${units})`}><input id="b-w" className="input" inputMode="decimal" value={f.w} onChange={(e) => setF({ ...f, w: e.target.value })} /></Field>
          {MEAS.map(([k, l]) => <Field key={k} label={`${l} (${lenU})`}><input id={"b-" + k} className="input" inputMode="decimal" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>)}
        </div>
        <div className="tiny muted">Weigh in at the same time of day, ideally morning, for a cleaner trend.</div>
        {err && <div className="errtxt">{err}</div>}
        <button className="btn primary block" onClick={save}>Save</button>
      </div>
    </Sheet>
  );
}

function RatingTab({ state }) {
  const [a, setA] = useState("STR");
  const h = state.ratingHistory || [];
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="card"><div className="h3">Overall rating</div><LineChart data={h.map((x) => ({ x: x.date, y: x.ovr }))} fmtX={(d) => fmtD(parseDay(d))} empty="One point is recorded per day you use the app. Come back after more activity." /></div>
      <div className="card">
        <div className="h3" style={{ marginBottom: 8 }}>Attribute progression</div>
        <Chips value={a} onChange={setA} options={ATTRS.map((x) => [x.k, x.ab])} />
        <div style={{ marginTop: 8 }}><LineChart data={h.filter((x) => x.a?.[a] != null).map((x) => ({ x: x.date, y: x.a[a] }))} fmtX={(d) => fmtD(parseDay(d))} empty={`${ATTRS.find((x) => x.k === a).name} history needs at least two days of data.`} /></div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Gym years: one square per day, lit when you trained
export function trainingDayMap(state) {
  const m = {};
  for (const w of state.workouts) { const k = dayKey(w.startedAt); (m[k] = m[k] || []).push(w.name); }
  for (const c of state.cardio) (m[c.date] = m[c.date] || []).push(c.type[0].toUpperCase() + c.type.slice(1) + ` ${c.minutes} min`);
  return m;
}
const daysBetweenD = (a, b) => Math.round((parseDay(dayKey(b)) - parseDay(dayKey(a))) / 864e5);

function YearGrid({ year, days, today, onPick, picked }) {
  const start = weekStart(new Date(year, 0, 1));
  const cols = Math.ceil((daysBetweenD(start, new Date(year, 11, 31)) + 1) / 7);
  const C = 6.2, G = 1.6, S = C + G, top = 14;
  const W = cols * S, H = top + 7 * S;
  const cells = [], labels = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < 7; r++) {
    const d = addDays(start, c * 7 + r);
    if (d.getFullYear() !== year) continue;
    const k = dayKey(d);
    if (d.getDate() === 1) labels.push({ x: c * S, m: d.getMonth() });
    const lit = !!days[k], fut = k > today;
    cells.push(<rect key={k} x={c * S} y={top + r * S} width={C} height={C} rx="1.4" fill={lit ? "#9B72FF" : fut ? "#131219" : "#2A2635"} stroke={k === picked ? "#fff" : k === today ? "#C4A8FF" : "none"} strokeWidth={k === picked || k === today ? 1 : 0} onClick={() => onPick(k)} style={{ cursor: "pointer" }}><title>{k}</title></rect>);
  }
  return (
    <svg className="chart" viewBox={`-1 0 ${W + 2} ${H}`} role="img" aria-label={`Training days in ${year}`}>
      {labels.map((l) => <text key={l.m} x={l.x} y={9} style={{ fontSize: 7.5 }}>{MONTHS[l.m]}</text>)}
      {cells}
    </svg>
  );
}

function GymYears({ state }) {
  const days = useMemo(() => trainingDayMap(state), [state.workouts, state.cardio]);
  const today = dayKey();
  const nowY = new Date().getFullYear();
  const keys = Object.keys(days).sort();
  const firstY = Math.min(nowY, keys.length ? +keys[0].slice(0, 4) : nowY, state.profile?.createdAt ? new Date(state.profile.createdAt).getFullYear() : nowY);
  const years = [];
  for (let y = nowY; y >= firstY; y--) years.push(y);
  const [picked, setPicked] = useState(null);
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div><div className="h2">Your gym years</div><div className="small muted">One square per day, lit on the days you trained (workouts and cardio). Tap a square for details.</div></div>
      {picked && (
        <div className="card tight between">
          <div><div className="h3">{parseDay(picked).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</div>
            <div className="tiny muted">{days[picked] ? days[picked].join(" · ") : picked > today ? "Still ahead of you" : "No training logged"}</div></div>
          <button className="iconbtn sm" onClick={() => setPicked(null)} aria-label="Close details"><Icon n="x" s={16} /></button>
        </div>
      )}
      {!keys.length && <div className="notice">No training logged yet. Finish a workout or log cardio and your first square lights up. Nothing here is estimated or back-filled.</div>}
      {years.map((y) => {
        const months = MONTHS.map((m, i) => {
          const dim = new Date(y, i + 1, 0).getDate();
          const elapsed = y < nowY ? dim : y > nowY ? 0 : i < new Date().getMonth() ? dim : i === new Date().getMonth() ? new Date().getDate() : 0;
          let n = 0; for (let d = 1; d <= dim; d++) if (days[`${y}-${String(i + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`]) n++;
          return { m, n, dim, elapsed };
        });
        const total = months.reduce((s, x) => s + x.n, 0);
        const best = months.reduce((a, b) => (b.n > a.n ? b : a));
        return (
          <div key={y} className="card stack" style={{ gap: 12 }}>
            <div className="between"><div className="disp num" style={{ fontSize: 30, fontWeight: 800, lineHeight: 1 }}>{y}</div><div className="small muted num"><b style={{ color: "var(--tx)" }}>{total}</b> day{total === 1 ? "" : "s"} trained</div></div>
            <YearGrid year={y} days={days} today={today} picked={picked} onPick={setPicked} />
            <div className="grid3" style={{ gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
              {months.map((x) => (
                <div key={x.m} className="card flat tight" style={{ padding: "8px 9px", opacity: x.elapsed ? 1 : 0.4 }} title={`${x.n} of ${x.dim} days`}>
                  <div className="between"><span className="tiny muted">{x.m}</span>{x.n > 0 && x === best && <Icon n="star" s={11} style={{ color: "var(--p2)" }} />}</div>
                  <div className="num" style={{ fontFamily: "var(--fd)", fontWeight: 800, fontSize: 20, lineHeight: 1.1 }}>{x.n}<span className="tiny muted" style={{ fontFamily: "var(--fb)", fontWeight: 600 }}>/{x.elapsed || x.dim}</span></div>
                  <div className="bar" style={{ height: 4, marginTop: 4 }}><i style={{ width: `${x.elapsed ? (x.n / x.elapsed) * 100 : 0}%` }} /></div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <div className="disp" style={{ textAlign: "center", fontSize: 24, fontWeight: 800, color: "var(--p2)", margin: "6px 0 4px" }}>See you there in {nowY + 1}</div>
      <div className="tiny muted" style={{ textAlign: "center" }}>Monthly counts show days trained out of days so far in that month.</div>
    </div>
  );
}
