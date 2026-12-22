import { unitPrefs, waterText, waterOut, waterStep, dayKey, addDays, parseDay, dayTotals, FOODS, uid } from "./engine.js";
import { Icon, Ring, Bar, Sheet, Field, Seg } from "./ui.jsx";
import { BarcodeScanner, ScannedFood, lookupBarcode } from "./barcode.jsx";
const { useState } = React;

const SLOTS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["dinner", "Dinner"], ["snack", "Snacks"]];

export function Nutrition({ state, r, actions }) {
  const [date, setDate] = useState(dayKey());
  const [add, setAdd] = useState(null);
  const [why, setWhy] = useState(false);
  const t = r.targets;
  const U = unitPrefs(state.profile);
  const day = state.nutrition[date] || { meals: [], water: 0 };
  const tot = dayTotals(day);
  const isToday = date === dayKey();
  const label = isToday ? "Today" : date === dayKey(addDays(new Date(), -1)) ? "Yesterday" : parseDay(date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const remain = (a, b) => Math.round(b - a);
  // recent foods for one-tap re-logging
  const recent = [];
  const seen = new Set();
  for (const k of Object.keys(state.nutrition).sort().reverse()) for (const m of [...(state.nutrition[k].meals || [])].reverse()) { if (!seen.has(m.name) && recent.length < 12) { seen.add(m.name); recent.push(m); } }
  return (
    <div>
      <div className="topbar">
        <div><div className="eyebrow">Nutrition</div><div className="h1">{label}</div></div>
        <div className="row" style={{ gap: 6 }}>
          <button className="iconbtn" onClick={() => setDate(dayKey(addDays(parseDay(date), -1)))} aria-label="Previous day"><Icon n="left" s={20} /></button>
          <button className="iconbtn" disabled={isToday} onClick={() => setDate(dayKey(addDays(parseDay(date), 1)))} aria-label="Next day"><Icon n="right" s={20} /></button>
        </div>
      </div>
      {!t ? <div className="card empty">Complete your profile to calculate targets.</div> : (
        <>
          <div className="card row" style={{ gap: 16 }}>
            <Ring v={tot.kcal} max={t.kcal}>
              <div className="disp num" style={{ fontSize: 30, fontWeight: 800, lineHeight: 1 }}>{Math.abs(remain(tot.kcal, t.kcal))}</div>
              <div className="tiny muted">{tot.kcal > t.kcal ? "kcal over" : "kcal left"}</div>
            </Ring>
            <div className="stack" style={{ flex: 1, gap: 10 }}>
              {[["Protein", tot.protein, t.protein], ["Carbs", tot.carbs, t.carbs], ["Fat", tot.fat, t.fat]].map(([n, v, m]) => (
                <div key={n}>
                  <div className="between small"><span className="h3" style={{ fontSize: 13.5 }}>{n}</span><span className="num muted tiny">{Math.round(v)} / {m} g</span></div>
                  <div style={{ marginTop: 4 }}><Bar v={v} max={m} over={n !== "Protein"} /></div>
                </div>
              ))}
              <div className="tiny muted num">{Math.round(tot.kcal)} of {t.kcal} kcal eaten</div>
            </div>
          </div>
          <div className="card tight between" style={{ marginTop: 10 }}>
            <div className="row"><Icon n="drop" s={22} style={{ color: "var(--p2)" }} /><div><div className="h3 num">{U.vol === "floz" ? `${waterOut(day.water, U)} / ${waterText(t.water, U)}` : `${(day.water / 1000).toFixed(2)} / ${waterText(t.water, U, 1)}`}</div><div className="tiny muted">Water</div></div></div>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn ghost sm" disabled={!day.water} onClick={() => actions.water(date, -Math.min(day.water, waterStep(U)))} aria-label={`Remove ${U.vol === "floz" ? "8 fl oz" : "250 ml"}`}>−</button>
              <button className="btn ghost sm" onClick={() => actions.water(date, waterStep(U))}>{U.vol === "floz" ? "+8 fl oz" : "+250 ml"}</button>
              <button className="btn ghost sm" onClick={() => actions.water(date, waterStep(U) * 2)}>{U.vol === "floz" ? "+16" : "+500"}</button>
            </div>
          </div>
          <div className="section">
            {SLOTS.map(([k, l]) => {
              const items = day.meals.filter((m) => m.slot === k);
              const kc = items.reduce((s, m) => s + (+m.kcal || 0), 0);
              return (
                <div key={k} className="card tight">
                  <div className="between"><div><div className="h3">{l}</div><div className="tiny muted num">{Math.round(kc)} kcal</div></div><button className="btn ghost sm" onClick={() => setAdd(k)}><Icon n="plus" s={16} /> Add</button></div>
                  {items.length > 0 && <div className="list" style={{ marginTop: 6 }}>{items.map((m) => (
                    <div className="li" key={m.id}>
                      <div style={{ flex: 1, minWidth: 0 }}><div className="small" style={{ fontWeight: 600 }}>{m.name}</div><div className="tiny muted num">{Math.round(m.kcal)} kcal · P {Math.round(m.p)} · C {Math.round(m.c)} · F {Math.round(m.f)}</div></div>
                      <button className="iconbtn sm" onClick={() => actions.removeFood(date, m.id)} aria-label={`Delete ${m.name}`}><Icon n="trash" s={15} /></button>
                    </div>
                  ))}</div>}
                </div>
              );
            })}
          </div>
          <div className="section">
            <button className="card tight between" onClick={() => setWhy(!why)} aria-expanded={why}>
              <div style={{ textAlign: "left" }}><div className="h3">Your targets{t.custom ? " (custom)" : ""}</div><div className="tiny muted num">{t.kcal} kcal · {t.protein} g protein · {t.carbs} g carbs · {t.fat} g fat</div></div>
              <Icon n={why ? "down" : "right"} s={18} />
            </button>
            {why && (
              <div className="notice">
                <div style={{ marginBottom: 6 }}>Resting energy (Mifflin-St Jeor{t.sexKnown ? "" : ", sex not set so averaged"}) ≈ {t.bmr} kcal. With {state.profile.daysPerWeek} training days, daily burn ≈ {t.tdee} kcal.</div>
                <div style={{ marginBottom: 6 }}>{t.why} Protein set at {t.protPerKg} g per kg. Fat at least 0.8 g/kg; carbs fill the rest.</div>
                <div>These are approximate estimates, not medical or dietetic advice. Adjust based on 2–3 weeks of weigh-ins, and override them in Settings if a professional has given you numbers.</div>
              </div>
            )}
            <div className="tiny muted">NTR rewards landing near these targets consistently. Eating far above or below them lowers it either way. Food values are approximate.</div>
          </div>
        </>
      )}
      {add && <FoodSheet slot={add} recent={recent} onClose={() => setAdd(null)} onSave={(m) => { actions.addFood(date, m); setAdd(null); }} />}
    </div>
  );
}

function FoodSheet({ slot, recent, onSave, onClose }) {
  const [mode, setMode] = useState(recent.length ? "recent" : "quick");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ name: "", kcal: "", p: "", c: "", f: "", servings: "1" });
  const [err, setErr] = useState("");
  const [scanning, setScanning] = useState(false), [scan, setScan] = useState(null); // scan: { code, loading, prod, error }
  const onCode = async (code) => {
    setScanning(false); setScan({ code, loading: true }); setErr("");
    try {
      const prod = await lookupBarcode(code);
      if (!prod) { setScan(null); setF({ name: "", kcal: "", p: "", c: "", f: "", servings: "1" }); setMode("manual"); setErr(`Barcode ${code} isn't in the food database yet. Enter it from the label.`); return; }
      setScan({ code, prod });
    } catch (e) { setScan({ code, error: e.message || "Lookup failed. Check your connection." }); }
  };
  const list = FOODS.filter((x) => x.n.toLowerCase().includes(q.toLowerCase()));
  const pick = (x) => { setF({ name: x.n || x.name, kcal: String(x.kcal), p: String(x.p), c: String(x.c), f: String(x.f), servings: "1" }); setMode("manual"); };
  const save = () => {
    const s = parseFloat(f.servings) || 1;
    const n = (v) => (v === "" ? 0 : parseFloat(v));
    const vals = { kcal: n(f.kcal), p: n(f.p), c: n(f.c), f: n(f.f) };
    if (!f.name.trim()) return setErr("Give the food a name.");
    if (Object.values(vals).some((v) => isNaN(v) || v < 0)) return setErr("Values must be numbers of 0 or more.");
    if (!(vals.kcal > 0)) return setErr("Enter calories.");
    if (vals.kcal > 5000 || s > 20 || s <= 0) return setErr("That looks too large. Check the values and servings.");
    const macroK = vals.p * 4 + vals.c * 4 + vals.f * 9;
    if (macroK > vals.kcal * 1.35 + 40) return setErr(`Macros add up to about ${Math.round(macroK)} kcal, much more than ${vals.kcal}. Check the numbers.`);
    onSave({ id: uid(), slot, name: s !== 1 ? `${f.name.trim()} ×${s}` : f.name.trim(), kcal: vals.kcal * s, p: vals.p * s, c: vals.c * s, f: vals.f * s });
  };
  return (
    <Sheet title={`Add to ${SLOTS.find((s) => s[0] === slot)[1].toLowerCase()}`} onClose={onClose} action={mode === "manual" && !scan ? { label: "Add", onClick: save } : null}>
      <div className="stack" style={{ gap: 12 }}>
        {scan ? (
          scan.loading ? <div className="empty small"><div className="spinner" style={{ margin: "0 auto 10px" }} />Looking up {scan.code}…</div>
          : scan.error ? <div className="stack" style={{ gap: 10 }}><div className="errtxt">{scan.error}</div><button className="btn ghost" onClick={() => onCode(scan.code)}>Try again</button><button className="btn subtle sm" onClick={() => setScan(null)}>Back</button></div>
          : <ScannedFood prod={scan.prod} onRescan={() => { setScan(null); setScanning(true); }}
              onManual={(name) => { setScan(null); setF({ name, kcal: "", p: "", c: "", f: "", servings: "1" }); setMode("manual"); }}
              onAdd={(x) => onSave({ id: uid(), slot, ...x })} />
        ) : <>
        <button className="btn ghost block scan-btn" onClick={() => setScanning(true)}><Icon n="barcode" s={20} /> Scan a barcode</button>
        <Seg value={mode} onChange={(v) => { setMode(v); setErr(""); }} options={[...(recent.length ? [["recent", "Recent"]] : []), ["quick", "Common foods"], ["manual", "Manual"]]} />
        {mode === "recent" && (
          <div className="list" style={{ maxHeight: 360, overflowY: "auto" }}>
            {recent.map((x) => <button key={x.id} className="li" style={{ width: "100%", textAlign: "left" }} onClick={() => pick(x)}><div style={{ flex: 1 }}><div className="small" style={{ fontWeight: 600 }}>{x.name}</div><div className="tiny muted num">{Math.round(x.kcal)} kcal · P {Math.round(x.p)} · C {Math.round(x.c)} · F {Math.round(x.f)}</div></div><Icon n="plus" s={18} /></button>)}
          </div>
        )}
        {mode === "quick" && (
          <>
            <input id="food-q" className="input" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="list" style={{ maxHeight: 340, overflowY: "auto" }}>
              {list.map((x) => <button key={x.n} className="li" style={{ width: "100%", textAlign: "left" }} onClick={() => pick(x)}><div style={{ flex: 1 }}><div className="small" style={{ fontWeight: 600 }}>{x.n}</div><div className="tiny muted num">{x.kcal} kcal · P {x.p} · C {x.c} · F {x.f}</div></div><Icon n="plus" s={18} /></button>)}
              {!list.length && <div className="empty small">Not in the list. Switch to Manual to enter it.</div>}
            </div>
            <div className="tiny muted">Typical values per serving. Brands vary, so check your label when you can.</div>
          </>
        )}
        {mode === "manual" && (
          <form className="stack" style={{ gap: 12 }} onSubmit={(e) => { e.preventDefault(); save(); }}>
            <div className="row" style={{ gap: 8, alignItems: "flex-end" }}>
              <div style={{ flex: 1 }}><Field label="Food"><input id="food-n" className="input" value={f.name} enterKeyHint="next" onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Turkey sandwich" /></Field></div>
              <div style={{ width: 84 }}><Field label="Servings"><input id="food-s" className="input" inputMode="decimal" value={f.servings} onChange={(e) => setF({ ...f, servings: e.target.value })} /></Field></div>
            </div>
            <div className="grid2" style={{ gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
              <Field label="Calories"><input id="food-k" className="input" inputMode="decimal" value={f.kcal} onChange={(e) => setF({ ...f, kcal: e.target.value })} /></Field>
              <Field label="Protein g"><input id="food-p" className="input" inputMode="decimal" value={f.p} onChange={(e) => setF({ ...f, p: e.target.value })} /></Field>
              <Field label="Carbs g"><input id="food-c" className="input" inputMode="decimal" value={f.c} onChange={(e) => setF({ ...f, c: e.target.value })} /></Field>
              <Field label="Fat g"><input id="food-f" className="input" inputMode="decimal" enterKeyHint="done" value={f.f} onChange={(e) => setF({ ...f, f: e.target.value })} /></Field>
            </div>
            <div className="tiny muted">Only the name and calories are required. Leave a macro blank if you don't know it.</div>
            {err && <div className="errtxt">{err}</div>}
            <button type="submit" className="btn primary block">Add food</button>
          </form>
        )}
        </>}
      </div>
      {scanning && <BarcodeScanner onCode={onCode} onClose={() => setScanning(false)} />}
    </Sheet>
  );
}
