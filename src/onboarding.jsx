import { GOALS, EQUIPMENT, EQUIP_PRESETS, STYLES, toDisp, fromDisp, round, unitPrefs, METRIC, IMPERIAL } from "./engine.js";
import { Icon, Chips, Field, Seg } from "./ui.jsx";
import { Logo } from "./logo.jsx";
const { useState } = React;

const DIETS = [["none", "No restrictions"], ["vegetarian", "Vegetarian"], ["vegan", "Vegan"], ["pescatarian", "Pescatarian"], ["halal", "Halal"], ["kosher", "Kosher"], ["dairyfree", "Dairy-free"], ["glutenfree", "Gluten-free"]];
const GOAL_DESC = {
  muscle: "Add size. Rating weighs strength, progress and consistency.",
  fatloss: "Lose fat, keep muscle. Rating weighs consistency, nutrition and endurance.",
  strength: "Lift heavier. Rating weighs strength most of all.",
  endurance: "Go longer and faster. Rating weighs endurance and consistency.",
  general: "Be capable at everything. Balanced weights across all six attributes.",
};

export function resizePhoto(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = 200, c = document.createElement("canvas");
      c.width = c.height = s;
      const m = Math.min(img.width, img.height);
      c.getContext("2d").drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
      URL.revokeObjectURL(url);
      res(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => rej(new Error("Couldn't read that image."));
    img.src = url;
  });
}

const blank = { name: "", age: "", sex: "", units: "kg", heightCm: "", weightKg: "", targetWeightKg: "", goal: "", experience: "", historyNote: "", recentWeeks: 0, daysPerWeek: 3, duration: 60, cardioMin: "", fiveK: "", lifts: {}, equipment: EQUIP_PRESETS.gym, style: "balanced", preferred: "", avoid: "", diet: ["none"], dietNotes: "", sleepHours: "", photo: null };

export function Onboarding({ initial, onDone, onCancel, onRestore }) {
  const editing = !!initial;
  const [p, setP] = useState(() => (initial ? { ...blank, ...initial } : blank));
  const [step, setStep] = useState(0);
  const [errs, setErrs] = useState({});
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const u = p.units, hu = unitPrefs(p).h;
  const [disp, setDisp] = useState(() => ({
    w: p.weightKg ? toDisp(p.weightKg, u) : "", tw: p.targetWeightKg ? toDisp(p.targetWeightKg, u) : "",
    cm: p.heightCm || "", ft: p.heightCm ? Math.floor(Math.round(p.heightCm / 2.54) / 12) : "", inch: p.heightCm ? Math.round(p.heightCm / 2.54) % 12 : "",
    lifts: Object.fromEntries(["bench", "squat", "deadlift"].map((k) => [k, { w: p.lifts?.[k]?.w ? toDisp(p.lifts[k].w, u) : "", r: p.lifts?.[k]?.r || "" }])),
  }));
  const steps = ["You", "Goal", "Training", "Setup", "Lifestyle"];

  const validate = () => {
    const e = {};
    if (step === 0) {
      if (!p.name.trim()) e.name = "Add a name for your card.";
      const age = +p.age; if (!(age >= 13 && age <= 100)) e.age = "Enter an age between 13 and 100.";
      const w = fromDisp(disp.w, u); if (!(w >= 30 && w <= 300)) e.w = "Enter your current weight.";
      const h = hu === "ftin" ? ((+disp.ft || 0) * 12 + (+disp.inch || 0)) * 2.54 : +disp.cm; if (!(h >= 120 && h <= 230)) e.h = "Enter your height.";
      if (disp.tw !== "" && disp.tw != null) { const tw = fromDisp(disp.tw, u); if (!(tw >= 30 && tw <= 300)) e.tw = "Target weight looks off."; }
    }
    if (step === 1 && !p.goal) e.goal = "Pick your main goal.";
    if (step === 2) {
      if (!p.experience) e.exp = "Pick your experience level.";
      if (p.fiveK !== "" && !(+p.fiveK >= 12 && +p.fiveK <= 90)) e.fiveK = "5K time should be in minutes (12–90).";
      if (p.cardioMin !== "" && !(+p.cardioMin >= 0 && +p.cardioMin <= 2000)) e.cardio = "Minutes per week, 0–2000.";
    }
    if (step === 4 && p.sleepHours !== "" && !(+p.sleepHours >= 3 && +p.sleepHours <= 14)) e.sleep = "Hours between 3 and 14.";
    setErrs(e);
    return !Object.keys(e).length;
  };

  const finish = () => {
    const heightCm = hu === "ftin" ? round(((+disp.ft || 0) * 12 + (+disp.inch || 0)) * 2.54, 0.5) : +disp.cm;
    const lifts = {};
    for (const k of ["bench", "squat", "deadlift"]) { const w = fromDisp(disp.lifts[k].w, u), r = parseInt(disp.lifts[k].r); if (w > 0 && r > 0 && r <= 20) lifts[k] = { w, r }; }
    onDone({
      ...p, name: p.name.trim(), age: +p.age, heightCm, weightKg: fromDisp(disp.w, u), targetWeightKg: disp.tw ? fromDisp(disp.tw, u) : null,
      cardioMin: p.cardioMin === "" ? "" : +p.cardioMin, fiveK: p.fiveK === "" ? "" : +p.fiveK, sleepHours: p.sleepHours === "" ? "" : +p.sleepHours, lifts,
      createdAt: initial?.createdAt || Date.now(),
    });
  };
  const next = () => { if (!validate()) return; if (step < steps.length - 1) setStep(step + 1); else finish(); };

  return (
    <div className="app">
      <div className="scroll" style={{ paddingBottom: 120 }}>
        <div className="between" style={{ marginBottom: 18 }}>
          {step > 0 || editing ? <button className="iconbtn" onClick={() => (step > 0 ? setStep(step - 1) : onCancel())} aria-label="Back"><Icon n="left" /></button> : <div style={{ width: 40 }} />}
          <div className="row" style={{ gap: 8 }}><Logo size={28} /><div style={{ fontWeight: 600, fontSize: 17, letterSpacing: ".24em" }}>FODDER</div></div>
          <div className="tiny muted" style={{ width: 40, textAlign: "right" }}>{step + 1}/{steps.length}</div>
        </div>
        <div className="steps" style={{ marginBottom: 22 }}>{steps.map((s, i) => <i key={s} className={i <= step ? "on" : ""} />)}</div>

        {step === 0 && (
          <div className="stack" style={{ gap: 16 }}>
            {!editing && <div><div className="h1">Earn your rating.</div><p className="muted" style={{ margin: "8px 0 0" }}>Your player card starts provisional and moves only when you log real training, food and recovery.</p></div>}
            {!editing && onRestore && <button className="card tight between" onClick={onRestore}><span className="row small"><Icon n="upload" s={18} style={{ color: "var(--p2)" }} /> Already have a backup? Restore it</span><Icon n="right" s={16} /></button>}
            {editing && <div className="h1">Edit profile</div>}
            <div className="row" style={{ gap: 14 }}>
              <label className="avatar-pick" style={{ cursor: "pointer" }} aria-label="Choose profile photo">
                {p.photo ? <img src={p.photo} alt="" /> : <Icon n="user" />}
                <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files[0]; if (f) { try { set("photo", await resizePhoto(f)); } catch (er) {} } }} />
              </label>
              <div style={{ flex: 1 }}>
                <Field label="Name on your card" error={errs.name}><input id="ob-name" className={"input" + (errs.name ? " err" : "")} value={p.name} maxLength={18} onChange={(e) => set("name", e.target.value)} placeholder="First name" /></Field>
                {p.photo && <button className="btn subtle" style={{ paddingLeft: 0 }} onClick={() => set("photo", null)}>Use silhouette instead</button>}
              </div>
            </div>
            <Field label="Units" hint="You can set each unit separately later in Settings."><Seg value={u} onChange={(v) => {
              const hcm = hu === "ftin" ? ((+disp.ft || 0) * 12 + (+disp.inch || 0)) * 2.54 : +disp.cm;
              setDisp((d) => ({ ...d, w: d.w ? toDisp(fromDisp(d.w, u), v) : "", tw: d.tw ? toDisp(fromDisp(d.tw, u), v) : "",
                cm: hcm > 0 ? Math.round(hcm) : "", ft: hcm > 0 ? Math.floor(Math.round(hcm / 2.54) / 12) : "", inch: hcm > 0 ? Math.round(hcm / 2.54) % 12 : "",
                lifts: Object.fromEntries(Object.entries(d.lifts).map(([k, x]) => [k, { ...x, w: x.w ? toDisp(fromDisp(x.w, u), v) : "" }])) }));
              setP((x) => ({ ...x, ...(v === "lb" ? IMPERIAL : METRIC) }));
            }} options={[["kg", "Metric (kg, cm)"], ["lb", "Imperial (lb, ft)"]]} /></Field>
            <div className="grid2">
              <Field label="Age" error={errs.age}><input id="ob-age" className={"input" + (errs.age ? " err" : "")} inputMode="numeric" value={p.age} onChange={(e) => set("age", e.target.value.replace(/\D/g, ""))} /></Field>
              <Field label="Sex (for estimates)">
                <select id="ob-sex" className="input" value={p.sex} onChange={(e) => set("sex", e.target.value)}>
                  <option value="">Prefer not to say</option><option value="male">Male</option><option value="female">Female</option>
                </select>
              </Field>
            </div>
            {hu === "cm" ? (
              <Field label="Height (cm)" error={errs.h}><input id="ob-h" className={"input" + (errs.h ? " err" : "")} inputMode="decimal" value={disp.cm} onChange={(e) => setDisp({ ...disp, cm: e.target.value })} /></Field>
            ) : (
              <Field label="Height" error={errs.h}>
                <div className="grid2"><input id="ob-ft" className="input" inputMode="numeric" placeholder="ft" value={disp.ft} onChange={(e) => setDisp({ ...disp, ft: e.target.value })} /><input id="ob-in" className="input" inputMode="numeric" placeholder="in" value={disp.inch} onChange={(e) => setDisp({ ...disp, inch: e.target.value })} /></div>
              </Field>
            )}
            <div className="grid2">
              <Field label={`Current weight (${u})`} error={errs.w}><input id="ob-w" className={"input" + (errs.w ? " err" : "")} inputMode="decimal" value={disp.w} onChange={(e) => setDisp({ ...disp, w: e.target.value })} /></Field>
              <Field label={`Target weight (${u})`} error={errs.tw} hint="Optional"><input id="ob-tw" className="input" inputMode="decimal" value={disp.tw} onChange={(e) => setDisp({ ...disp, tw: e.target.value })} /></Field>
            </div>
            <div className="tiny muted">Sex is only used to choose calorie and strength-standard formulas. Leaving it blank uses a blended estimate.</div>
          </div>
        )}

        {step === 1 && (
          <div className="stack">
            <div className="h1">What's the main goal?</div>
            <p className="muted" style={{ margin: 0 }}>This sets how your overall rating is weighted.</p>
            {Object.entries(GOALS).map(([k, g]) => (
              <button key={k} className={"choice" + (p.goal === k ? " on" : "")} onClick={() => set("goal", k)}>
                <div className="disp" style={{ fontWeight: 800, fontSize: 18, width: 44, color: "var(--p2)" }}>{g.pos}</div>
                <div><div className="t">{g.label}</div><div className="small muted">{GOAL_DESC[k]}</div></div>
              </button>
            ))}
            {errs.goal && <div className="errtxt">{errs.goal}</div>}
          </div>
        )}

        {step === 2 && (
          <div className="stack" style={{ gap: 16 }}>
            <div className="h1">Your training</div>
            <Field label="Experience" error={errs.exp}><Chips value={p.experience} onChange={(v) => set("experience", v)} options={[["beginner", "Beginner (<1 yr)"], ["intermediate", "Intermediate (1–3 yrs)"], ["advanced", "Advanced (3+ yrs)"]]} /></Field>
            <Field label="Training history" hint="Optional. Sports, past programs, injuries you train around."><textarea id="ob-hist" className="input" value={p.historyNote} onChange={(e) => set("historyNote", e.target.value)} placeholder="e.g. Played hockey, lifted on and off for a year" /></Field>
            <Field label="Of the last 4 weeks, how many did you train as planned?"><Chips value={p.recentWeeks} onChange={(v) => set("recentWeeks", v)} options={[0, 1, 2, 3, 4].map((n) => [n, String(n)])} /></Field>
            <Field label="Gym days per week"><Chips value={p.daysPerWeek} onChange={(v) => set("daysPerWeek", v)} options={[1, 2, 3, 4, 5, 6].map((n) => [n, String(n)])} /></Field>
            <Field label="Workout length"><Chips value={p.duration} onChange={(v) => set("duration", v)} options={[30, 45, 60, 75, 90].map((n) => [n, n + " min"])} /></Field>
            <div className="grid2">
              <Field label="Cardio min / week" error={errs.cardio} hint="Optional"><input id="ob-cardio" className="input" inputMode="numeric" value={p.cardioMin} onChange={(e) => set("cardioMin", e.target.value.replace(/\D/g, ""))} /></Field>
              <Field label="Recent 5K (min)" error={errs.fiveK} hint="Optional"><input id="ob-5k" className="input" inputMode="decimal" value={p.fiveK} onChange={(e) => set("fiveK", e.target.value)} /></Field>
            </div>
            <div className="card flat stack" style={{ gap: 10 }}>
              <div><div className="h3">Know your numbers? (optional)</div><div className="tiny muted">A recent working set, e.g. 80 × 5. Used for a starting estimate only, marked as self-reported.</div></div>
              {[["bench", "Bench press"], ["squat", "Back squat"], ["deadlift", "Deadlift"]].map(([k, l]) => (
                <div key={k} className="row" style={{ gap: 8 }}>
                  <div className="small" style={{ flex: 1.2 }}>{l}</div>
                  <input id={"ob-l-" + k} className="input" style={{ flex: 1, height: 40 }} inputMode="decimal" placeholder={u} value={disp.lifts[k].w} onChange={(e) => setDisp({ ...disp, lifts: { ...disp.lifts, [k]: { ...disp.lifts[k], w: e.target.value } } })} />
                  <span className="muted">×</span>
                  <input id={"ob-r-" + k} className="input" style={{ flex: 0.7, height: 40 }} inputMode="numeric" placeholder="reps" value={disp.lifts[k].r} onChange={(e) => setDisp({ ...disp, lifts: { ...disp.lifts, [k]: { ...disp.lifts[k], r: e.target.value.replace(/\D/g, "") } } })} />
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="stack" style={{ gap: 16 }}>
            <div className="h1">Equipment & preferences</div>
            <Field label="Quick set"><Chips value={null} onChange={(v) => set("equipment", EQUIP_PRESETS[v])} options={[["gym", "Public / commercial gym"], ["home", "Home gym"], ["bodyweight", "Bodyweight only"]]} /></Field>
            <Field label="Available equipment"><Chips multi value={p.equipment} onChange={(v) => set("equipment", v)} options={EQUIPMENT.map((e) => [e.k, e.n])} /></Field>
            <Field label="Exercise style" hint="Which kind of exercise to pick first when building your plan."><Chips value={p.style || "balanced"} onChange={(v) => set("style", v)} options={STYLES} /></Field>
            {!(p.equipment.includes("machine") || p.equipment.includes("cable")) && p.equipment.length > 0 && <div className="notice">No machines or cables selected. If you train at a public gym, tap Public / commercial gym above.</div>}
            <Field label="Exercises you enjoy" hint="Comma-separated. Preferred where they fit."><input id="ob-pref" className="input" value={p.preferred} onChange={(e) => set("preferred", e.target.value)} placeholder="e.g. deadlift, pull-up" /></Field>
            <Field label="Exercises to avoid" hint="Comma-separated. Never programmed."><input id="ob-avoid" className="input" value={p.avoid} onChange={(e) => set("avoid", e.target.value)} placeholder="e.g. back squat, dips" /></Field>
          </div>
        )}

        {step === 4 && (
          <div className="stack" style={{ gap: 16 }}>
            <div className="h1">Food & sleep</div>
            <Field label="Dietary preferences"><Chips multi value={p.diet} onChange={(v) => set("diet", v.length > 1 ? v.filter((x) => x !== "none") : v.length ? v : ["none"])} options={DIETS} /></Field>
            <Field label="Anything else about how you eat?" hint="Optional. Allergies, foods you dislike, meal timing."><textarea id="ob-diet" className="input" value={p.dietNotes} onChange={(e) => set("dietNotes", e.target.value)} /></Field>
            <Field label="Typical sleep (hours per night)" error={errs.sleep} hint="Optional, if you know it."><input id="ob-sleep" className="input" inputMode="decimal" value={p.sleepHours} onChange={(e) => set("sleepHours", e.target.value)} /></Field>
          </div>
        )}
      </div>
      <div className="nav" style={{ padding: "12px 16px calc(env(safe-area-inset-bottom) + 12px)" }}>
        <button className="btn primary block" style={{ flex: 1, flexDirection: "row", fontSize: 15, color: "#0E0A18" }} onClick={next}>
          {step < steps.length - 1 ? "Continue" : editing ? "Save profile" : "Reveal my card"}
        </button>
      </div>
    </div>
  );
}
