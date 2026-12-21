import { unitPrefs, distOut, distIn, speedText, STYLES, EQUIP_PRESETS, unitText, LIB, libByName, SPLITS, MUSCLES, EQUIPMENT, generateProgram, prescribe, alternativesFor, suggestion, exerciseHistory, workoutStats, computePRs, toDisp, fromDisp, uid, dayKey, e1rm, round, GOALS, parseDay } from "./engine.js";
import { Icon, Sheet, Chips, Field, Seg, Overlay, useInterval } from "./ui.jsx";
const { useState, useMemo, useEffect, useRef } = React;

const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
export const restFmt = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${s}s`);
export const SUG_PILL = { increase: ["good", "Increase"], reps: ["p", "Add reps"], hold: ["warn", "Hold"], deload: ["bad", "Deload"], estimate: ["p", "Estimate"] };

// ---------------------------------------------------------------- Train tab
export function Train({ state, actions }) {
  const [view, setView] = useState("plan");
  const [info, setInfo] = useState(null);
  const [openEx, setOpenEx] = useState(null);
  const [swap, setSwap] = useState(null);
  const [addTo, setAddTo] = useState(null);
  const p = state.profile, prog = state.program, u = p.units;
  return (
    <div>
      <div className="topbar">
        <div><div className="eyebrow">Train</div><div className="h1">{prog ? prog.splitName : "Your training"}</div></div>
        <button className="iconbtn" onClick={actions.openCardio} aria-label="Log cardio"><Icon n="run" s={20} /></button>
      </div>
      {!p.equipment.includes("machine") && !p.equipment.includes("cable") && (
        <div className="card tight stack" style={{ gap: 8, marginBottom: 12 }}>
          <div className="small">Your equipment list has <b>no machines or cables</b>, so plans skip machine exercises.</div>
          <button className="btn primary sm" onClick={actions.usePublicGym}>I train at a public gym: add all equipment</button>
        </div>
      )}
      <Seg value={view} onChange={setView} options={[["plan", "Program"], ["history", "History"]]} />
      {view === "plan" ? (
        <div className="section" style={{ marginTop: 14 }}>
          {!prog ? (
            <div className="card empty">
              <Icon n="train" s={34} />
              <div className="h3" style={{ color: "var(--tx)" }}>Build your first program</div>
              <div>Generated from your goal ({GOALS[p.goal].label.toLowerCase()}), {p.daysPerWeek} days a week, {p.duration}-minute sessions and your equipment.</div>
              <button className="btn primary" onClick={actions.openGenerator}>Build program</button>
            </div>
          ) : (
            <>
              <div className="card tight">
                <div className="between">
                  <div className="small muted">{prog.days.length} days · ~{prog.duration} min · {prog.intensity} intensity</div>
                  <span className="pill">{prog.source === "rules" ? "Auto-built" : "Custom"}</span>
                </div>
                {prog.notes?.length > 0 && <details style={{ marginTop: 8 }}><summary className="small" style={{ cursor: "pointer", color: "var(--p2)" }}>Programming notes</summary><ul className="small muted" style={{ paddingLeft: 18, margin: "8px 0 0" }}>{prog.notes.map((n, i) => <li key={i} style={{ marginBottom: 4 }}>{n}</li>)}</ul></details>}
              </div>
              {prog.days.map((d, di) => {
                const next = di === state.nextDay % prog.days.length;
                return (
                  <div key={di} className={"card stack" + (next ? " accent" : "")} style={{ gap: 10 }}>
                    <div className="between">
                      <div><div className="row" style={{ gap: 8 }}><span className="disp" style={{ fontSize: 22, fontWeight: 700 }}>{d.name}</span>{next && <span className="pill p">Up next</span>}</div><div className="small muted">{d.focus} · ~{d.estMin} min</div></div>
                      <button className="btn sm primary" disabled={!!state.active} onClick={() => actions.startWorkout(di)}>Start</button>
                    </div>
                    <div className="list">
                      {d.exercises.map((ex, ei) => {
                        const s = suggestion(state, ex.name, ex);
                        const open = openEx === ex.id;
                        return (
                          <div key={ex.id}>
                            <div className="li" style={{ gap: 8 }}>
                              <button style={{ flex: 1, minWidth: 0, textAlign: "left" }} onClick={() => setOpenEx(open ? null : ex.id)} aria-expanded={open}>
                                <div className="h3">{ex.name}</div>
                                <div className="tiny muted">{ex.sets} × {ex.repLow}–{ex.repHigh} · rest {restFmt(ex.rest)} · {ex.muscle}</div>
                                {s.w > 0 && SUG_PILL[s.type] && <div className="tiny" style={{ marginTop: 3, color: "var(--p2)" }}>Suggested: {toDisp(s.w, u)} {u}</div>}
                              </button>
                              {!open && SUG_PILL[s.type] && <span className={"pill " + SUG_PILL[s.type][0]}>{SUG_PILL[s.type][1]}</span>}
                              {open && <button className="btn primary sm" onClick={() => setSwap({ di, ei })}><Icon n="swap" s={15} /> Swap</button>}
                              <button className="iconbtn sm" onClick={() => setOpenEx(open ? null : ex.id)} aria-label={open ? "Close editor" : `Edit ${ex.name}`}><Icon n={open ? "x" : "edit"} s={15} /></button>
                            </div>
                            {open && (
                              <div className="card flat stack" style={{ gap: 10, marginBottom: 10, padding: 12 }}>
                                <div className="grid3">
                                  <Stepper label="Sets" value={ex.sets} min={1} max={8} onChange={(v) => actions.editProgramEx(di, ei, { sets: v })} />
                                  <Stepper label="Min reps" value={ex.repLow} min={1} max={ex.repHigh} onChange={(v) => actions.editProgramEx(di, ei, { repLow: v })} />
                                  <Stepper label="Max reps" value={ex.repHigh} min={ex.repLow} max={30} onChange={(v) => actions.editProgramEx(di, ei, { repHigh: v })} />
                                </div>
                                <Field label="Rest between sets"><Chips value={ex.rest} onChange={(v) => actions.editProgramEx(di, ei, { rest: v })} options={[45, 60, 90, 120, 150, 180, 240].map((n) => [n, restFmt(n)])} /></Field>
                                <div className="small muted">{unitText(s.text, u)}</div>
                                <div className="row wrap" style={{ gap: 6 }}>
                                  <button className="btn ghost sm" onClick={() => setSwap({ di, ei })}><Icon n="swap" s={15} /> Swap</button>
                                  <button className="btn ghost sm" onClick={() => setInfo({ di, ei })}><Icon n="info" s={15} /> How to</button>
                                  <button className="btn ghost sm" disabled={ei === 0} onClick={() => actions.moveProgramEx(di, ei, -1)} aria-label="Move up">↑</button>
                                  <button className="btn ghost sm" disabled={ei === d.exercises.length - 1} onClick={() => actions.moveProgramEx(di, ei, 1)} aria-label="Move down">↓</button>
                                  <button className="btn danger sm" onClick={() => { actions.removeFromProgram(di, ei); setOpenEx(null); }} aria-label="Remove exercise"><Icon n="trash" s={15} /></button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <button className="btn subtle" style={{ alignSelf: "flex-start", paddingLeft: 0 }} onClick={() => setAddTo(di)}><Icon n="plus" s={16} /> Add exercise to {d.name}</button>
                  </div>
                );
              })}
              <div className="tiny muted">Tap the pencil next to any exercise to swap it, change sets, reps or rest, reorder or remove it.</div>
              <div className="grid2">
                <button className="btn ghost" onClick={actions.openGenerator}><Icon n="spark" s={18} /> Rebuild</button>
                <button className="btn ghost" disabled={!!state.active} onClick={() => actions.startWorkout(null)}><Icon n="plus" s={18} /> Blank workout</button>
              </div>
            </>
          )}
          <button className="card tight between" onClick={actions.openCardio}>
            <div className="row"><Icon n="run" s={20} style={{ color: "var(--p2)" }} /><div style={{ textAlign: "left" }}><div className="h3">Log cardio</div><div className="tiny muted">Runs, rides, rows and swims with distance measure your EDR attribute.</div></div></div>
            <Icon n="right" s={18} />
          </button>
        </div>
      ) : (
        <History state={state} actions={actions} />
      )}
      {info && prog?.days[info.di]?.exercises[info.ei] && <ExerciseInfo state={state} ex={prog.days[info.di].exercises[info.ei]} onClose={() => setInfo(null)} />}
      {swap && prog?.days[swap.di]?.exercises[swap.ei] && <SwapSheet state={state} name={prog.days[swap.di].exercises[swap.ei].name} onClose={() => setSwap(null)} onPick={(n) => { actions.replaceInProgram(swap.di, swap.ei, n); setSwap(null); }} />}
      {addTo != null && <ExercisePicker state={state} onClose={() => setAddTo(null)} onPick={(n) => { actions.addProgramEx(addTo, n); setAddTo(null); }} />}
    </div>
  );
}

function History({ state, actions }) {
  const u = state.profile.units;
  const prs = computePRs(state.workouts);
  const ws = [...state.workouts].sort((a, b) => b.startedAt - a.startedAt);
  const cardio = [...state.cardio].sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <div className="section" style={{ marginTop: 14 }}>
      {!ws.length && !cardio.length && <div className="card empty"><Icon n="list" s={30} />Completed workouts and cardio appear here, with full set-by-set detail you can review and edit.</div>}
      {ws.length > 0 && <div className="card tight"><div className="list">
        {ws.map((w) => {
          const st = workoutStats(w);
          const n = prs.filter((x) => x.wid === w.id).length;
          return (
            <button key={w.id} className="li" style={{ width: "100%", textAlign: "left" }} onClick={() => actions.openWorkout(w.id)}>
              <div style={{ flex: 1 }}>
                <div className="h3">{w.name}</div>
                <div className="tiny muted">{fmtDate(w.startedAt)} · {st.sets} sets · {toDisp(st.volume, u).toLocaleString()} {u} · {st.duration} min</div>
              </div>
              {n > 0 && <span className="pill good"><Icon n="trophy" s={12} /> {n}</span>}
              {w.pain && <span className="pill bad">Pain</span>}
              <Icon n="right" s={16} />
            </button>
          );
        })}
      </div></div>}
      {cardio.length > 0 && <>
        <div className="h2" style={{ marginTop: 6 }}>Cardio</div>
        <div className="card tight"><div className="list">
          {cardio.map((c) => (
            <div key={c.id} className="li">
              <Icon n="run" s={18} style={{ color: "var(--p2)" }} />
              <div style={{ flex: 1 }}><div className="h3" style={{ textTransform: "capitalize" }}>{c.type}</div><div className="tiny muted">{fmtDate(parseDay(c.date))} · {c.minutes} min{c.km ? ` · ${distOut(c.km, unitPrefs(state.profile))} ${unitPrefs(state.profile).dist} · ${speedText(c.km, c.minutes, unitPrefs(state.profile))}` : ""}</div></div>
              <button className="iconbtn sm" aria-label="Delete cardio entry" onClick={() => actions.deleteCardio(c.id)}><Icon n="trash" s={16} /></button>
            </div>
          ))}
        </div></div>
      </>}
    </div>
  );
}

export function ExerciseInfo({ state, ex, onClose }) {
  const lib = libByName(ex.name);
  const p = state.profile;
  const s = suggestion(state, ex.name, ex.repHigh ? ex : null);
  const hist = (exerciseHistory(state.workouts)[ex.name] || []).slice(-3).reverse();
  return (
    <Sheet title={ex.name} onClose={onClose}>
      <div className="stack">
        <div className="row wrap" style={{ gap: 6 }}><span className="pill">{ex.muscle || lib?.m}</span>{ex.sets && <span className="pill">{ex.sets} × {ex.repLow}–{ex.repHigh}</span>}{ex.rest && <span className="pill">Rest {restFmt(ex.rest)}</span>}{ex.rir && <span className="pill">{ex.rir} RIR</span>}</div>
        <div className="card flat"><div className="lbl" style={{ marginBottom: 4 }}>How to</div><div className="small">{lib?.cue || "Move through a full, controlled range of motion. Stop the set if form breaks down."}</div></div>
        <div className="card flat"><div className="lbl" style={{ marginBottom: 4 }}>Progression</div><div className="small">{unitText(s.text, p.units)}</div></div>
        {hist.length > 0 && <div className="card flat"><div className="lbl" style={{ marginBottom: 4 }}>Recent sessions</div>{hist.map((h, i) => <div key={i} className="small kv"><span>{fmtDate(h.t)}</span><span className="num">{h.sets.map((x) => `${toDisp(x.w || 0, p.units)}×${x.r}`).join("  ")}</span></div>)}</div>}
      </div>
    </Sheet>
  );
}

export function ExercisePicker({ state, onPick, onClose }) {
  const [q, setQ] = useState("");
  const [m, setM] = useState("all");
  const [own, setOwn] = useState(true);
  const eq = state.profile.equipment;
  const list = LIB.filter((e) => (m === "all" || e.m === m) && (!own || e.eq.every((x) => x === "bodyweight" || eq.includes(x))) && e.n.toLowerCase().includes(q.toLowerCase()));
  const custom = q.trim().length > 2 && !LIB.some((e) => e.n.toLowerCase() === q.trim().toLowerCase());
  return (
    <Sheet title="Choose exercise" onClose={onClose}>
      <div className="stack">
        <input id="pick-q" className="input" placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ overflowX: "auto", margin: "0 -16px", padding: "0 16px" }}><div className="row" style={{ gap: 6, width: "max-content" }}>{["all", ...MUSCLES].map((x) => <button key={x} className={"chip" + (m === x ? " on" : "")} onClick={() => setM(x)} style={{ textTransform: "capitalize" }}>{x}</button>)}</div></div>
        <label className="row small muted"><input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} /> Only my equipment</label>
        <div className="list">
          {custom && <button className="li" style={{ width: "100%", textAlign: "left" }} onClick={() => onPick(q.trim())}><Icon n="plus" s={18} /><div className="h3">Add “{q.trim()}” as custom</div></button>}
          {list.map((e) => <button key={e.id} className="li" style={{ width: "100%", textAlign: "left" }} onClick={() => onPick(e.n)}><div style={{ flex: 1 }}><div className="h3">{e.n}</div><div className="tiny muted" style={{ textTransform: "capitalize" }}>{e.m} · {e.eq.join(", ")}</div></div><Icon n="plus" s={18} /></button>)}
          {!list.length && !custom && <div className="empty small">No matches. Type a name to add a custom exercise.</div>}
        </div>
      </div>
    </Sheet>
  );
}

export function SwapSheet({ state, name, onPick, onClose }) {
  const [browse, setBrowse] = useState(false);
  const p = state.profile, u = p.units;
  const hist = useMemo(() => exerciseHistory(state.workouts), [state.workouts]);
  const cur = libByName(name);
  const alts = alternativesFor(name, p.equipment, p.avoid).map(libByName).filter(Boolean);
  const isMach = (e) => e.eq.some((q) => q === "machine" || q === "cable");
  if (p.style === "machines") alts.sort((a, b) => isMach(b) - isMach(a));
  if (p.style === "free") alts.sort((a, b) => isMach(a) - isMach(b));
  if (browse) return <ExercisePicker state={state} onClose={() => setBrowse(false)} onPick={onPick} />;
  return (
    <Sheet title="Swap exercise" onClose={onClose}>
      <div className="stack" style={{ gap: 10 }}>
        <div className="small muted">Replacing <b style={{ color: "var(--tx)" }}>{name}</b>{cur ? ` (${cur.m})` : ""}. Sets, reps and rest stay the same.</div>
        {alts.length > 0 && <div className="lbl">Same movement, your equipment</div>}
        <div className="list">
          {alts.map((e) => {
            const h = hist[e.n]; const last = h?.[h.length - 1];
            return (
              <button key={e.id} className="li" style={{ width: "100%", textAlign: "left" }} onClick={() => onPick(e.n)}>
                <div style={{ flex: 1 }}><div className="h3">{e.n}</div><div className="tiny muted" style={{ textTransform: "capitalize" }}>{e.eq.join(", ")}{last ? ` · last ${last.sets.map((s) => `${toDisp(s.w || 0, u)}×${s.r}`).join(" ")}` : ""}</div></div>
                <span className="pill p"><Icon n="swap" s={12} /> Use</span>
              </button>
            );
          })}
          {!alts.length && <div className="empty small">No direct alternatives with your equipment. Browse the full list instead.</div>}
        </div>
        <button className="btn ghost block" onClick={() => setBrowse(true)}><Icon n="list" s={16} /> Browse all exercises</button>
      </div>
    </Sheet>
  );
}

function Stepper({ label, value, min, max, onChange }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="row" style={{ gap: 4, background: "var(--bg)", border: "1px solid var(--line)", borderRadius: 12, padding: 3 }}>
        <button className="iconbtn sm" style={{ border: 0 }} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Decrease ${label}`}>−</button>
        <div className="num" style={{ flex: 1, textAlign: "center", fontWeight: 800 }}>{value}</div>
        <button className="iconbtn sm" style={{ border: 0 }} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`Increase ${label}`}>+</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Generator (rules engine, offline)
export function Generator({ state, onSave, onClose }) {
  const p = state.profile;
  const [o, setO] = useState({
    split: p.daysPerWeek <= 3 ? "full" : p.daysPerWeek === 4 ? "ul" : "ppl", days: Math.min(6, p.daysPerWeek), duration: p.duration, intensity: "moderate",
    equipment: p.equipment, style: p.style || "balanced", preferred: p.preferred, avoid: p.avoid,
    customDays: [["chest", "triceps"], ["back", "biceps"], ["quads", "hamstrings", "glutes"], ["shoulders", "core"], ["chest", "back"], ["quads", "glutes", "calves"]],
  });
  const [preview, setPreview] = useState(null);
  const set = (k, v) => setO((x) => ({ ...x, [k]: v }));
  const customBad = o.split === "custom" && o.customDays.slice(0, o.days).some((d) => !d?.length);

  if (preview) {
    return (
      <Sheet title="Your program" onClose={onClose} action={{ label: "Save", onClick: () => onSave(preview) }}>
        <div className="stack">
          <div className="small muted">{preview.splitName} · {preview.days.length} days. Tap Save to make it your active plan. You can swap or edit any exercise afterwards.</div>
          {preview.days.map((d, i) => (
            <div key={i} className="card tight">
              <div className="between"><div className="disp" style={{ fontSize: 19, fontWeight: 700 }}>{d.name}</div><span className="tiny muted">~{d.estMin} min</span></div>
              <div className="tiny muted" style={{ marginBottom: 6 }}>{d.focus}</div>
              {d.exercises.map((e) => <div key={e.id} className="kv small"><span style={{ color: "var(--tx)" }}>{e.name}</span><span className="num">{e.sets}×{e.repLow}–{e.repHigh} · {restFmt(e.rest)}</span></div>)}
            </div>
          ))}
          {preview.notes?.length > 0 && <div className="notice">{preview.notes.map((n, i) => <div key={i} style={{ marginBottom: 4 }}>• {n}</div>)}</div>}
          {state.program && <div className="tiny muted">Saving replaces your current program. Your workout history is kept.</div>}
          <div className="grid2"><button className="btn ghost" onClick={() => setPreview(null)}>Adjust</button><button className="btn primary" onClick={() => onSave(preview)}>Save plan</button></div>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title="Build program" onClose={onClose}>
      <div className="stack" style={{ gap: 16 }}>
        <Field label="Split"><Chips value={o.split} onChange={(v) => set("split", v)} options={Object.entries(SPLITS).map(([k, s]) => [k, s.name])} /></Field>
        <Field label="Training days per week"><Chips value={o.days} onChange={(v) => set("days", v)} options={[1, 2, 3, 4, 5, 6].map((n) => [n, String(n)])} /></Field>
        {o.split === "custom" && (
          <div className="stack" style={{ gap: 10 }}>
            {Array.from({ length: o.days }, (_, i) => (
              <Field key={i} label={`Day ${i + 1} muscle groups`}>
                <Chips multi value={o.customDays[i] || []} onChange={(v) => set("customDays", o.customDays.map((d, j) => (j === i ? v : d)))} options={MUSCLES.map((m) => [m, m[0].toUpperCase() + m.slice(1)])} />
              </Field>
            ))}
          </div>
        )}
        <Field label="Session length"><Chips value={o.duration} onChange={(v) => set("duration", v)} options={[30, 45, 60, 75, 90].map((n) => [n, n + " min"])} /></Field>
        <Field label="Intensity" hint={o.intensity === "low" ? "About 3 reps in reserve, fewer sets. Good for returning or busy weeks." : o.intensity === "high" ? "0–1 reps in reserve, extra sets on compounds (not for beginners)." : "1–2 reps in reserve. The sustainable default."}>
          <Seg value={o.intensity} onChange={(v) => set("intensity", v)} options={[["low", "Low"], ["moderate", "Moderate"], ["high", "High"]]} />
        </Field>
        <Field label="Where do you train?"><Chips value={o.equipment.length === EQUIP_PRESETS.gym.length ? "gym" : null} onChange={(v) => set("equipment", EQUIP_PRESETS[v])} options={[["gym", "Public / commercial gym"], ["home", "Home gym"], ["bodyweight", "Bodyweight only"]]} /></Field>
        <Field label="Equipment available"><Chips multi value={o.equipment} onChange={(v) => set("equipment", v)} options={EQUIPMENT.map((e) => [e.k, e.n])} /></Field>
        {!o.equipment.includes("machine") && !o.equipment.includes("cable") && <div className="notice">Machines and cables are off, so no machine or cable exercises will be programmed. At a public gym, tap Public / commercial gym.</div>}
        <Field label="Exercise style"><Seg value={o.style} onChange={(v) => set("style", v)} options={STYLES.map(([k, l]) => [k, l === "Machines & cables" ? "Machines" : l])} /></Field>
        <div className="grid2">
          <Field label="Prefer"><input id="gen-pref" className="input" value={o.preferred} onChange={(e) => set("preferred", e.target.value)} placeholder="e.g. deadlift" /></Field>
          <Field label="Avoid"><input id="gen-avoid" className="input" value={o.avoid} onChange={(e) => set("avoid", e.target.value)} placeholder="e.g. dips" /></Field>
        </div>
        {customBad && <div className="errtxt">Pick at least one muscle group for each day.</div>}
        <button className="btn primary block" disabled={customBad} onClick={() => setPreview(generateProgram(p, o))}><Icon n="spark" s={16} /> Build my program</button>
        <div className="tiny muted">Uses evidence-based set, rep and rest ranges for your goal, fitted to your session length and equipment.</div>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- Active workout
export function startWorkoutState(state, dayIdx) {
  const u = state.profile.units;
  if (dayIdx == null || !state.program) return { id: uid(), name: "Workout", dayIndex: null, startedAt: Date.now(), exercises: [] };
  const d = state.program.days[dayIdx];
  return { id: uid(), name: d.name, dayIndex: dayIdx, startedAt: Date.now(), exercises: d.exercises.map((ex) => newActiveEx(state, ex.name, ex, u)) };
}
export function newActiveEx(state, name, presc, u) {
  const lib = libByName(name);
  const pr = presc && presc.sets ? { sets: presc.sets, repLow: presc.repLow, repHigh: presc.repHigh, rest: presc.rest, rir: presc.rir } : lib ? prescribe(state.profile.goal, lib, "moderate", state.profile.experience) : { sets: 3, repLow: 8, repHigh: 12, rest: 90, rir: "1–2" };
  const s = suggestion(state, name, pr);
  const w = s.w != null && (SUG_PILL[s.type] || s.type === "info") ? String(toDisp(s.w, u)) : "";
  return { id: uid(), name, muscle: lib?.m || "other", presc: pr, sug: s, skipped: false, sets: Array.from({ length: pr.sets }, () => ({ w, r: "", done: false })) };
}

export function nextSetOf(a) {
  const f = a.live?.focus;
  if (f && a.exercises[f.ei] && !a.exercises[f.ei].skipped && a.exercises[f.ei].sets[f.si] && !a.exercises[f.ei].sets[f.si].done) return f;
  for (let ei = 0; ei < a.exercises.length; ei++) {
    const e = a.exercises[ei];
    if (e.skipped) continue;
    const si = e.sets.findIndex((s) => !s.done);
    if (si >= 0) return { ei, si };
  }
  return null;
}
const clock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

let audioCtx = null;
function primeAudio() { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === "suspended") audioCtx.resume(); } catch (e) {} }
function beep() {
  try {
    if (audioCtx) [0, 0.25, 0.5].forEach((t, i) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.frequency.value = i === 2 ? 1046 : 784; g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.18); o.connect(g).connect(audioCtx.destination); o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.2); });
  } catch (e) {}
  try { navigator.vibrate && navigator.vibrate([250, 120, 250]); } catch (e) {}
}

export function ActiveWorkout({ state, actions }) {
  const a = state.active, u = state.profile.units;
  const [, tick] = useState(0);
  useInterval(() => tick((x) => x + 1), 500);
  const [menu, setMenu] = useState(null);
  const [swap, setSwap] = useState(null);
  const [picker, setPicker] = useState(null);
  const [finish, setFinish] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [bad, setBad] = useState(null);
  const [logErr, setLogErr] = useState("");
  const hist = useMemo(() => exerciseHistory(state.workouts), [state.workouts]);
  const live = a.live || { phase: "idle" };
  const now = Date.now();
  const el = Math.floor((now - a.startedAt) / 1000);
  const nxt = nextSetOf(a);
  const restLeft = live.phase === "rest" ? Math.max(0, Math.ceil((live.restEnd - now) / 1000)) : 0;
  const restDone = live.phase === "rest" && restLeft === 0;
  const beeped = useRef(null);
  useEffect(() => { if (restDone && beeped.current !== live.restEnd) { beeped.current = live.restEnd; beep(); } }, [restDone]);
  const cur = live.phase === "set" || live.phase === "log" ? { ei: live.ei, si: live.si } : nxt;
  const curEx = cur ? a.exercises[cur.ei] : null;
  const curSet = curEx ? curEx.sets[cur.si] : null;

  const upd = (fn) => actions.updateActive(fn);
  const startRest = (x, ei) => { const r = x.exercises[ei]?.presc?.rest || 90; x.live = { phase: "rest", restEnd: Date.now() + r * 1000, restTotal: r, fromEi: ei }; };
  const startSet = (target) => { primeAudio(); const t = target || nxt; if (!t) return; upd((x) => { x.live = { phase: "set", ei: t.ei, si: t.si, setStart: Date.now() }; }); };
  const endSet = () => upd((x) => { x.live = { ...x.live, phase: "log", dur: Math.max(1, Math.round((Date.now() - x.live.setStart) / 1000)) }; });
  const logSet = () => {
    const s = a.exercises[live.ei].sets[live.si];
    const r = parseInt(s.r), w = s.w === "" ? 0 : parseFloat(s.w);
    if (!(r > 0 && r <= 100)) return setLogErr("Enter how many reps you did.");
    if (isNaN(w) || w < 0 || w >= 1000) return setLogErr("Weight looks off.");
    setLogErr("");
    upd((x) => { const t = x.exercises[live.ei].sets[live.si]; t.done = true; t.dur = live.dur; startRest(x, live.ei); });
  };
  const toggle = (ei, si) => {
    const s = a.exercises[ei].sets[si];
    if (!s.done) {
      const r = parseInt(s.r), w = s.w === "" ? 0 : parseFloat(s.w);
      if (!(r > 0 && r <= 100) || !(w >= 0 && w < 1000) || isNaN(w)) { setBad(`${ei}-${si}`); setTimeout(() => setBad(null), 1800); return; }
      primeAudio();
      upd((x) => { x.exercises[ei].sets[si].done = true; startRest(x, ei); });
    } else upd((x) => { x.exercises[ei].sets[si].done = false; });
  };
  const setVal = (ei, si, k, v) => upd((x) => { x.exercises[ei].sets[si][k] = String(v).replace(k === "r" ? /[^\d]/g : /[^\d.]/g, ""); });
  const bump = (k, d) => { const s = a.exercises[live.ei].sets[live.si]; const v = k === "r" ? Math.max(0, (parseInt(s.r) || 0) + d) : Math.max(0, round((parseFloat(s.w) || 0) + d, u === "lb" ? 2.5 : 1.25)); setVal(live.ei, live.si, k, String(v)); };
  const done = a.exercises.reduce((s, e) => s + (e.skipped ? 0 : e.sets.filter((x) => x.done).length), 0);
  const total = a.exercises.reduce((s, e) => s + (e.skipped ? 0 : e.sets.length), 0);
  const target = (ex) => (ex?.presc ? `${ex.presc.repLow}–${ex.presc.repHigh} reps` : "");
  const doSwap = (ei, n) => { const pr = a.exercises[ei].presc; upd((x) => { x.exercises[ei] = newActiveEx(state, n, pr, u); if (x.live && (x.live.phase === "set" || x.live.phase === "log") && x.live.ei === ei) x.live = { phase: "idle" }; }); };
  const ellip = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };

  return (
    <div className="overlay" style={{ zIndex: 42 }}>
      <div className="scroll" style={{ paddingBottom: 230 }}>
        <div className="topbar">
          <button className="iconbtn" onClick={actions.minimizeWorkout} aria-label="Minimise workout"><Icon n="down" /></button>
          <div style={{ textAlign: "center", flex: 1 }}>
            <div className="disp" style={{ fontSize: 22, fontWeight: 700 }}>{a.name}</div>
            <div className="small muted num">{Math.floor(el / 3600) ? Math.floor(el / 3600) + ":" : ""}{String(Math.floor((el % 3600) / 60)).padStart(2, "0")}:{String(el % 60).padStart(2, "0")} · {done}/{total} sets</div>
          </div>
          <button className="btn primary sm" onClick={() => setFinish(true)}>Finish</button>
        </div>
        <div className="stack">
          {a.exercises.length === 0 && <div className="card empty">Blank session. Add exercises as you go.</div>}
          {a.exercises.map((ex, ei) => {
            const h = hist[ex.name];
            const last = h?.[h.length - 1];
            const lib = libByName(ex.name);
            return (
              <div key={ex.id} className={"card ex" + (cur && cur.ei === ei ? " accent" : "")} style={ex.skipped ? { opacity: 0.5 } : null}>
                <div className="between" style={{ marginBottom: 6, alignItems: "flex-start" }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="h3">{ex.name}</div>
                    <div className="tiny muted">{ex.presc ? `${ex.presc.sets} × ${ex.presc.repLow}–${ex.presc.repHigh} · rest ${restFmt(ex.presc.rest)} · ${ex.presc.rir} RIR` : ""}{lib?.db ? " · weight per dumbbell" : lib?.bwAdd ? " · added weight" : ""}</div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button className="btn ghost sm" style={{ padding: "0 10px" }} onClick={() => setSwap(ei)} aria-label={`Swap ${ex.name}`}><Icon n="swap" s={15} /> Swap</button>
                    <button className="iconbtn sm" onClick={() => setMenu(ei)} aria-label={`More options for ${ex.name}`}><Icon n="more" s={18} w={3} /></button>
                  </div>
                </div>
                <div className="tiny" style={{ color: "var(--tx2)", marginBottom: 4 }}>Last time: {last ? last.sets.map((s) => `${toDisp(s.w || 0, u)}×${s.r}`).join("  ") : "no history"}</div>
                {ex.sug && SUG_PILL[ex.sug.type] && <div className="tiny" style={{ color: "var(--p2)", marginBottom: 10 }}>{unitText(ex.sug.text, u)}</div>}
                {ex.skipped ? <div className="small muted">Skipped</div> : (
                  <div className="stack" style={{ gap: 8 }}>
                    <div className="setrow tiny muted"><span style={{ textAlign: "center" }}>SET</span><span style={{ textAlign: "center" }}>{u.toUpperCase()}</span><span style={{ textAlign: "center" }}>REPS</span><span /></div>
                    {ex.sets.map((s, si) => {
                      const isCur = cur && cur.ei === ei && cur.si === si;
                      const running = isCur && live.phase === "set";
                      return (
                        <div key={si} className={"setrow" + (s.done ? " done" : "") + (isCur ? " cur" : "")}>
                          <button className="setno" onClick={() => !s.done && live.phase !== "set" && upd((x) => { x.live = { ...(x.live || {}), phase: x.live?.phase === "rest" ? "rest" : "idle", focus: { ei, si } }; })} aria-label={`Make set ${si + 1} the next set`}>{running ? <Icon n="timer" s={16} style={{ color: "var(--p)" }} /> : si + 1}</button>
                          <input id={`w-${ex.id}-${si}`} aria-label={`Set ${si + 1} weight`} className={"input num" + (bad === `${ei}-${si}` && isNaN(parseFloat(s.w || "0")) ? " err" : "")} inputMode="decimal" placeholder={last?.sets[si] ? String(toDisp(last.sets[si].w || 0, u)) : "0"} value={s.w} onChange={(e) => setVal(ei, si, "w", e.target.value)} />
                          <input id={`r-${ex.id}-${si}`} aria-label={`Set ${si + 1} reps`} className={"input num" + (bad === `${ei}-${si}` ? " err" : "")} inputMode="numeric" placeholder={ex.presc ? `${ex.presc.repLow}–${ex.presc.repHigh}` : "reps"} value={s.r} onChange={(e) => setVal(ei, si, "r", e.target.value)} />
                          <button className={"check" + (s.done ? " on" : "")} onClick={() => toggle(ei, si)} aria-label={s.done ? `Undo set ${si + 1}` : `Log set ${si + 1} as done`}><Icon n="check" s={20} w={2.4} /></button>
                        </div>
                      );
                    })}
                    {bad && bad.startsWith(ei + "-") && <div className="errtxt">Enter reps (and weight, or leave it empty for bodyweight) before logging the set.</div>}
                    <div className="row" style={{ gap: 8 }}>
                      <button className="btn ghost sm" style={{ flex: 1 }} onClick={() => upd((x) => { const ss = x.exercises[ei].sets; const l = ss[ss.length - 1]; ss.push({ w: l ? l.w : "", r: "", done: false }); })}><Icon n="plus" s={16} /> Add set</button>
                      {ex.sets.length > 1 && <button className="btn ghost sm" onClick={() => upd((x) => { x.exercises[ei].sets.pop(); if (x.live?.ei === ei && x.live.si >= x.exercises[ei].sets.length) x.live = { phase: "idle" }; })} aria-label="Remove last set"><Icon n="trash" s={16} /></button>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <button className="btn ghost block" onClick={() => setPicker("add")}><Icon n="plus" s={18} /> Add exercise</button>
          <button className="btn subtle" style={{ color: "var(--bad)" }} onClick={() => setConfirmDiscard(true)}>Discard workout</button>
        </div>
      </div>

      <div className={"live" + (restDone ? " ready" : "")} role="region" aria-label="Live set tracker" aria-live="polite">
        {live.phase === "set" && curEx && (
          <>
            <div className="between"><div className="eyebrow" style={{ color: "var(--p2)" }}>Set {cur.si + 1} of {curEx.sets.length} · in progress</div><span className="tiny muted">{target(curEx)}</span></div>
            <div className="between" style={{ marginTop: 4 }}>
              <div style={{ minWidth: 0 }}><div className="h3" style={ellip}>{curEx.name}</div><div className="small muted">{curSet.w ? `${curSet.w} ${u}` : "Bodyweight"}</div></div>
              <div className="live-t num">{clock(Math.floor((now - live.setStart) / 1000))}</div>
            </div>
            <button className="btn primary block" style={{ marginTop: 10, background: "var(--good)" }} onClick={endSet}><Icon n="check" s={18} w={2.4} /> End set</button>
          </>
        )}
        {live.phase === "log" && curEx && (
          <>
            <div className="between"><div className="eyebrow" style={{ color: "var(--p2)", ...ellip }}>Log set {cur.si + 1} · {curEx.name}</div><span className="tiny muted">{live.dur}s · {target(curEx)}</span></div>
            <div className="grid2" style={{ marginTop: 8 }}>
              <div className="field"><label>{u}</label><div className="row" style={{ gap: 4 }}>
                <button className="iconbtn sm" onClick={() => bump("w", -(u === "lb" ? 5 : 2.5))} aria-label="Less weight">−</button>
                <input id="live-w" className="input num" style={{ height: 40, textAlign: "center" }} inputMode="decimal" value={curSet.w} onChange={(e) => setVal(cur.ei, cur.si, "w", e.target.value)} placeholder="0" />
                <button className="iconbtn sm" onClick={() => bump("w", u === "lb" ? 5 : 2.5)} aria-label="More weight">+</button></div></div>
              <div className="field"><label>Reps done</label><div className="row" style={{ gap: 4 }}>
                <button className="iconbtn sm" onClick={() => bump("r", -1)} aria-label="One less rep">−</button>
                <input id="live-r" className="input num" style={{ height: 40, textAlign: "center" }} inputMode="numeric" value={curSet.r} onChange={(e) => setVal(cur.ei, cur.si, "r", e.target.value)} placeholder={curEx.presc ? String(curEx.presc.repHigh) : "0"} />
                <button className="iconbtn sm" onClick={() => bump("r", 1)} aria-label="One more rep">+</button></div></div>
            </div>
            {logErr && <div className="errtxt" style={{ marginTop: 6 }}>{logErr}</div>}
            <div className="row" style={{ gap: 8, marginTop: 10 }}>
              <button className="btn ghost" onClick={() => upd((x) => { x.live = { phase: "set", ei: live.ei, si: live.si, setStart: Date.now() - live.dur * 1000 }; })}>Resume</button>
              <button className="btn primary" style={{ flex: 1 }} onClick={logSet}>Save set & start rest</button>
            </div>
          </>
        )}
        {live.phase === "rest" && (
          <>
            <div className="between">
              <div className="eyebrow" style={{ color: restDone ? "var(--good)" : "var(--p2)" }}>{restDone ? "Rest over · begin your next set" : "Resting"}</div>
              {!restDone && <div className="row" style={{ gap: 6 }}>
                <button className="btn ghost sm" style={{ height: 30 }} onClick={() => upd((x) => { x.live.restEnd = Math.max(Date.now(), x.live.restEnd - 15000); })}>−15s</button>
                <button className="btn ghost sm" style={{ height: 30 }} onClick={() => upd((x) => { x.live.restEnd += 15000; x.live.restTotal += 15; })}>+15s</button>
              </div>}
            </div>
            <div className="between" style={{ marginTop: 4 }}>
              <div style={{ minWidth: 0 }}>
                {nxt ? <><div className="small muted">Next: set {nxt.si + 1} of {a.exercises[nxt.ei].sets.length}</div><div className="h3" style={ellip}>{a.exercises[nxt.ei].name}</div><div className="tiny muted">{a.exercises[nxt.ei].sets[nxt.si].w ? `${a.exercises[nxt.ei].sets[nxt.si].w} ${u} · ` : ""}{target(a.exercises[nxt.ei])}</div></> : <div className="h3">All sets done</div>}
              </div>
              <div className="live-t num" style={{ color: restDone ? "var(--good)" : "var(--tx)" }}>{restDone ? "GO" : clock(restLeft)}</div>
            </div>
            {!restDone && <div className="bar" style={{ marginTop: 8 }}><i style={{ width: `${(restLeft / live.restTotal) * 100}%`, transition: "width .5s linear" }} /></div>}
            {nxt ? <button className={"btn block " + (restDone ? "primary pulse" : "ghost")} style={{ marginTop: 10 }} onClick={() => startSet(nxt)}><Icon n="bolt" s={18} /> {restDone ? `Start set ${nxt.si + 1}` : "Skip rest & start set"}</button>
              : <button className="btn primary block" style={{ marginTop: 10 }} onClick={() => setFinish(true)}>Finish workout</button>}
          </>
        )}
        {live.phase === "idle" && (
          nxt ? (
            <div className="between" style={{ gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div className="eyebrow" style={{ color: "var(--p2)" }}>Up next · set {nxt.si + 1} of {a.exercises[nxt.ei].sets.length}</div>
                <div className="h3" style={ellip}>{a.exercises[nxt.ei].name}</div>
                <div className="tiny muted">{a.exercises[nxt.ei].sets[nxt.si].w ? `${a.exercises[nxt.ei].sets[nxt.si].w} ${u} · ` : ""}{target(a.exercises[nxt.ei])}</div>
              </div>
              <button className="btn primary" onClick={() => startSet(nxt)}><Icon n="bolt" s={18} /> Start set</button>
            </div>
          ) : (
            <div className="between"><div className="h3">{a.exercises.length ? "All sets done. Nice work." : "Add an exercise to begin."}</div>{a.exercises.length > 0 && <button className="btn primary" onClick={() => setFinish(true)}>Finish</button>}</div>
          )
        )}
      </div>

      {menu != null && a.exercises[menu] && (
        <Sheet title={a.exercises[menu].name} onClose={() => setMenu(null)}>
          <div className="stack">
            <div className="card flat small">{libByName(a.exercises[menu].name)?.cue || "Custom exercise. Use a full, controlled range of motion."}</div>
            <button className="btn primary block" onClick={() => { setSwap(menu); setMenu(null); }}><Icon n="swap" s={16} /> Swap exercise</button>
            <div className="grid2">
              <button className="btn ghost" onClick={() => { upd((x) => { x.exercises[menu].skipped = !x.exercises[menu].skipped; if (x.live?.ei === menu && x.live.phase !== "rest") x.live = { phase: "idle" }; }); setMenu(null); }}><Icon n="skip" s={16} /> {a.exercises[menu].skipped ? "Unskip" : "Skip"}</button>
              <button className="btn danger" onClick={() => { upd((x) => { x.exercises.splice(menu, 1); x.live = x.live?.phase === "rest" ? x.live : { phase: "idle" }; }); setMenu(null); }}><Icon n="trash" s={16} /> Remove</button>
            </div>
            <div className="grid2">
              <button className="btn ghost sm" disabled={menu === 0} onClick={() => { upd((x) => { const [e] = x.exercises.splice(menu, 1); x.exercises.splice(menu - 1, 0, e); if (x.live?.phase !== "rest") x.live = { phase: "idle" }; }); setMenu(null); }}>Move up</button>
              <button className="btn ghost sm" disabled={menu === a.exercises.length - 1} onClick={() => { upd((x) => { const [e] = x.exercises.splice(menu, 1); x.exercises.splice(menu + 1, 0, e); if (x.live?.phase !== "rest") x.live = { phase: "idle" }; }); setMenu(null); }}>Move down</button>
            </div>
          </div>
        </Sheet>
      )}
      {swap != null && a.exercises[swap] && <SwapSheet state={state} name={a.exercises[swap].name} onClose={() => setSwap(null)} onPick={(n) => { doSwap(swap, n); setSwap(null); }} />}
      {picker != null && <ExercisePicker state={state} onClose={() => setPicker(null)} onPick={(n) => { upd((x) => { x.exercises.push(newActiveEx(state, n, null, u)); }); setPicker(null); }} />}
      {finish && <FinishSheet state={state} onClose={() => setFinish(false)} onSave={(extra) => { setFinish(false); actions.finishWorkout(extra); }} onDiscard={() => { setFinish(false); setConfirmDiscard(true); }} />}
      {confirmDiscard && (
        <Sheet title="Discard workout?" onClose={() => setConfirmDiscard(false)}>
          <div className="stack"><div className="small muted">Nothing from this session will be saved and your rating won't change.</div>
            <div className="grid2"><button className="btn ghost" onClick={() => setConfirmDiscard(false)}>Keep training</button><button className="btn danger" onClick={actions.discardWorkout}>Discard</button></div></div>
        </Sheet>
      )}
    </div>
  );
}

export function convertActive(active, u) {
  return {
    id: active.id, name: active.name, dayIndex: active.dayIndex, startedAt: active.startedAt, endedAt: Date.now(),
    exercises: active.exercises.map((e) => ({
      name: e.name, muscle: e.muscle, skipped: e.skipped, presc: e.presc,
      sets: e.sets.filter((s) => s.done).map((s) => ({ w: s.w === "" ? 0 : fromDisp(s.w, u) || 0, r: parseInt(s.r) || 0, done: true, ...(s.dur ? { dur: s.dur } : {}) })),
    })).filter((e) => e.skipped || e.sets.length),
  };
}

function FinishSheet({ state, onClose, onSave, onDiscard }) {
  const [rpe, setRpe] = useState(8);
  const [pain, setPain] = useState(false);
  const [notes, setNotes] = useState("");
  const u = state.profile.units;
  const w = convertActive(state.active, u);
  const st = workoutStats(w);
  const prs = computePRs([...state.workouts, w]).filter((x) => x.wid === w.id);
  const unfinished = state.active.exercises.reduce((s, e) => s + (e.skipped ? 0 : e.sets.filter((x) => !x.done).length), 0);
  return (
    <Sheet title="Finish workout" onClose={onClose} action={st.sets ? { label: "Save", onClick: () => onSave({ rpe, pain, notes }) } : null}>
      <div className="stack" style={{ gap: 14 }}>
        <div className="grid2">
          <div className="card tight tile"><div className="v num">{st.sets}</div><div className="l">Sets</div></div>
          <div className="card tight tile"><div className="v num">{st.reps}</div><div className="l">Reps</div></div>
          <div className="card tight tile"><div className="v num">{toDisp(st.volume, u).toLocaleString()}</div><div className="l">Volume ({u})</div></div>
          <div className="card tight tile"><div className="v num">{Math.max(1, Math.round((Date.now() - state.active.startedAt) / 60000))}</div><div className="l">Minutes</div></div>
        </div>
        {prs.length > 0 && <div className="card accent small"><div className="h3" style={{ marginBottom: 4 }}><Icon n="trophy" s={16} /> {prs.length} personal record{prs.length > 1 ? "s" : ""}</div>{prs.map((x, i) => <div key={i} className="muted">{x.name}: {x.kind === "reps" ? `${x.r} reps` : `${toDisp(x.w, u)} ${u} × ${x.r}`}</div>)}</div>}
        {unfinished > 0 && <div className="notice">{unfinished} set{unfinished > 1 ? "s" : ""} not marked complete will not be saved.</div>}
        {st.sets === 0 ? (
          <><div className="errtxt">No completed sets yet. Mark sets complete with the check button, or discard this session.</div><button className="btn danger block" onClick={onDiscard}>Discard workout</button></>
        ) : (
          <>
            <Field label="How hard was the session overall? (RPE)"><Chips value={rpe} onChange={setRpe} options={[[6, "6 Easy"], [7, "7"], [8, "8"], [9, "9"], [10, "10 Max"]]} /></Field>
            <label className="card tight row" style={{ cursor: "pointer" }}>
              <input type="checkbox" checked={pain} onChange={(e) => setPain(e.target.checked)} />
              <div><div className="h3">I felt sharp or unusual pain</div><div className="tiny muted">Holds load increases on these exercises. Fodder can't diagnose injuries; persistent pain needs a professional.</div></div>
            </label>
            <Field label="Notes"><input id="fin-notes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" /></Field>
            <button className="btn primary block" onClick={() => onSave({ rpe, pain, notes })}>Save workout</button>
          </>
        )}
      </div>
    </Sheet>
  );
}

export function WorkoutDetail({ state, id, actions, onBack }) {
  const w = state.workouts.find((x) => x.id === id);
  const u = state.profile.units;
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState("");
  if (!w) return <Overlay title="Workout" onBack={onBack}><div className="empty">This workout was deleted.</div></Overlay>;
  const st = workoutStats(w);
  const prs = computePRs(state.workouts).filter((x) => x.wid === w.id);
  const startEdit = () => { setDraft(w.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ w: String(toDisp(s.w || 0, u)), r: String(s.r), dur: s.dur })) }))); setEdit(true); };
  const save = () => {
    for (const e of draft) for (const s of e.sets) { if (!(parseInt(s.r) > 0) || isNaN(parseFloat(s.w || "0"))) return setErr("Every set needs reps above 0 and a valid weight."); }
    actions.editWorkout(w.id, draft.map((e) => ({ ...e, sets: e.sets.map((s) => ({ w: fromDisp(s.w || "0", u) || 0, r: parseInt(s.r), done: true, ...(s.dur ? { dur: s.dur } : {}) })) })).filter((e) => e.sets.length || e.skipped));
    setEdit(false); setErr("");
  };
  const setD = (ei, si, k, v) => setDraft(draft.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.map((y, j) => (j === si ? { ...y, [k]: v } : y)) })));
  return (
    <Overlay title="Workout" onBack={onBack} right={!edit && <button className="iconbtn" onClick={startEdit} aria-label="Edit sets"><Icon n="edit" s={18} /></button>}>
      <div className="h1">{w.name}</div>
      <div className="small muted" style={{ marginBottom: 14 }}>{fmtDate(w.startedAt)} · {new Date(w.startedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}{w.rpe ? ` · RPE ${w.rpe}` : ""}</div>
      {!edit && <div className="grid2" style={{ marginBottom: 14 }}>
        <button className="btn ghost" onClick={() => actions.shareWorkout(w.id)}><Icon n="upload" s={16} /> Share image</button>
        <button className="btn ghost" onClick={() => actions.postWorkout(w.id)}><Icon n="friends" s={16} /> {state.posted?.[w.id] ? "Post again" : "Post to friends"}</button>
      </div>}
      <div className="grid2">
        <div className="card tight tile"><div className="v num">{st.sets}</div><div className="l">Sets</div></div>
        <div className="card tight tile"><div className="v num">{st.reps}</div><div className="l">Reps</div></div>
        <div className="card tight tile"><div className="v num">{toDisp(st.volume, u).toLocaleString()}</div><div className="l">Volume ({u})</div></div>
        <div className="card tight tile"><div className="v num">{st.duration}</div><div className="l">Minutes</div></div>
      </div>
      {w.pain && <div className="notice" style={{ marginTop: 10, borderColor: "rgba(255,107,122,.4)" }}>Pain was reported in this session. Loads are held for these exercises. If it persists, see a qualified professional.</div>}
      {w.notes && <div className="card tight small" style={{ marginTop: 10 }}>{w.notes}</div>}
      <div className="section">
        {(edit ? draft : w.exercises).map((e, ei) => (
          <div key={ei} className="card tight">
            <div className="between"><div className="h3">{e.name}</div>{prs.some((x) => x.name === e.name) && <span className="pill good"><Icon n="trophy" s={12} /> PR</span>}</div>
            {e.skipped ? <div className="small muted">Skipped</div> : edit ? (
              <div className="stack" style={{ gap: 6, marginTop: 8 }}>
                {e.sets.map((s, si) => (
                  <div key={si} className="setrow">
                    <span className="setno">{si + 1}</span>
                    <input id={`ed-w-${ei}-${si}`} aria-label="Weight" className="input num" inputMode="decimal" value={s.w} onChange={(ev) => setD(ei, si, "w", ev.target.value.replace(/[^\d.]/g, ""))} />
                    <input id={`ed-r-${ei}-${si}`} aria-label="Reps" className="input num" inputMode="numeric" value={s.r} onChange={(ev) => setD(ei, si, "r", ev.target.value.replace(/\D/g, ""))} />
                    <button className="check" aria-label="Delete set" onClick={() => setDraft(draft.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.filter((_, j) => j !== si) })))}><Icon n="trash" s={16} /></button>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ marginTop: 6 }}>{e.sets.map((s, si) => <div key={si} className="kv small"><span>Set {si + 1}{s.dur ? ` · ${s.dur}s` : ""}</span><span className="num">{s.w ? `${toDisp(s.w, u)} ${u}` : "BW"} × {s.r} <span className="muted">· e1RM {toDisp(e1rm(s.w || 0, s.r), u)}</span></span></div>)}</div>
            )}
          </div>
        ))}
      </div>
      {edit ? (
        <div className="stack" style={{ marginTop: 14 }}>{err && <div className="errtxt">{err}</div>}<div className="grid2"><button className="btn ghost" onClick={() => { setEdit(false); setErr(""); }}>Cancel</button><button className="btn primary" onClick={save}>Save changes</button></div></div>
      ) : (
        <button className="btn danger block" style={{ marginTop: 18 }} onClick={() => setConfirm(true)}><Icon n="trash" s={16} /> Delete workout</button>
      )}
      {confirm && <Sheet title="Delete this workout?" onClose={() => setConfirm(false)}><div className="stack"><div className="small muted">Its sets, volume and any records will be removed and your rating recalculated.</div><div className="grid2"><button className="btn ghost" onClick={() => setConfirm(false)}>Keep</button><button className="btn danger" onClick={() => { actions.deleteWorkout(w.id); onBack(); }}>Delete</button></div></div></Sheet>}
    </Overlay>
  );
}

export function CardioSheet({ units: U, onSave, onClose }) {
  const [c, setC] = useState({ type: "run", date: dayKey(), minutes: "", km: "" });
  const [err, setErr] = useState("");
  const save = () => {
    const m = parseFloat(c.minutes), km = c.km === "" ? null : distIn(c.km, U);
    if (!(m >= 1 && m <= 600)) return setErr("Enter a duration between 1 and 600 minutes.");
    if (km != null && !(km > 0 && km <= 400)) return setErr("Distance looks off.");
    if (km != null) { const sp = km / (m / 60); const lim = { run: 25, walk: 9, cycle: 60, row: 25, swim: 7, other: 80 }[c.type]; if (sp > lim) return setErr(`That's ${speedText(km, m, U)}, which is too fast for ${c.type}. Check distance and time.`); }
    if (c.date > dayKey()) return setErr("Date can't be in the future.");
    onSave({ id: uid(), type: c.type, date: c.date, minutes: m, km: km == null ? null : round(km, 0.01) });
  };
  return (
    <Sheet title="Log cardio" onClose={onClose} action={{ label: "Save", onClick: save }}>
      <div className="stack" style={{ gap: 14 }}>
        <Field label="Type"><Chips value={c.type} onChange={(v) => setC({ ...c, type: v })} options={[["run", "Run"], ["cycle", "Ride"], ["row", "Row"], ["swim", "Swim"], ["walk", "Walk"], ["other", "Other"]]} /></Field>
        <div className="grid2">
          <Field label="Minutes"><input id="c-min" className="input" inputMode="decimal" value={c.minutes} onChange={(e) => setC({ ...c, minutes: e.target.value })} /></Field>
          <Field label={`Distance (${U.dist === "mi" ? "miles" : "km"})`} hint="Optional, but needed to score performance"><input id="c-km" className="input" inputMode="decimal" value={c.km} onChange={(e) => setC({ ...c, km: e.target.value })} /></Field>
        </div>
        <Field label="Date"><input id="c-date" type="date" className="input" value={c.date} max={dayKey()} onChange={(e) => setC({ ...c, date: e.target.value })} /></Field>
        {err && <div className="errtxt">{err}</div>}
        <button className="btn primary block" onClick={save}>Save session</button>
      </div>
    </Sheet>
  );
}
