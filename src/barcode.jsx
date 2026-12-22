// Scan a food barcode with the camera and look up its nutrition on Open Food Facts.
import { Icon } from "./ui.jsx";

const { useState, useEffect, useRef } = React;

let scannerP = null;
function loadScanner() {
  if (window.FodderScanner) return Promise.resolve(window.FodderScanner);
  if (scannerP) return scannerP;
  scannerP = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = `scanner.js?v=${typeof __SCAN_V__ !== "undefined" ? __SCAN_V__ : "dev"}`;
    s.onload = () => res(window.FodderScanner);
    s.onerror = () => { scannerP = null; rej(new Error("Couldn't load the scanner. Check your connection.")); };
    document.head.appendChild(s);
  });
  return scannerP;
}

// Open Food Facts: free, public food database. Returns per-100 g and per-serving values when the label has them.
export async function lookupBarcode(code) {
  const first = await lookupOne(code);
  // 12-digit UPC codes are often stored as 13-digit EAN with a leading 0
  if (!first && code.length === 12) return lookupOne("0" + code);
  return first;
}
async function lookupOne(code) {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_en,brands,serving_size,serving_quantity,nutriments,image_front_small_url,quantity`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("Lookup failed. Try again.");
  const j = await r.json();
  if (j.status !== 1 || !j.product) return null;
  const p = j.product, n = p.nutriments || {};
  const num = (v) => (v === undefined || v === null || v === "" || isNaN(+v) ? null : +v);
  const kcal100 = num(n["energy-kcal_100g"]) ?? (num(n.energy_100g) != null ? num(n.energy_100g) / 4.184 : null);
  const per100 = kcal100 == null ? null : { kcal: kcal100, p: num(n.proteins_100g) ?? 0, c: num(n.carbohydrates_100g) ?? 0, f: num(n.fat_100g) ?? 0 };
  const sq = num(p.serving_quantity);
  const kcalS = num(n["energy-kcal_serving"]) ?? (num(n.energy_serving) != null ? num(n.energy_serving) / 4.184 : null);
  const perServing = kcalS != null
    ? { kcal: kcalS, p: num(n.proteins_serving) ?? 0, c: num(n.carbohydrates_serving) ?? 0, f: num(n.fat_serving) ?? 0 }
    : per100 && sq ? { kcal: per100.kcal * sq / 100, p: per100.p * sq / 100, c: per100.c * sq / 100, f: per100.f * sq / 100 } : null;
  const name = (p.product_name_en || p.product_name || "").trim();
  const brand = (p.brands || "").split(",")[0].trim();
  return { code, name: name || "Unnamed product", brand, image: p.image_front_small_url || null, servingLabel: p.serving_size || null, servingG: sq, per100, perServing };
}

// Full-screen camera with a guide box. Calls onCode(barcode) once.
export function BarcodeScanner({ onCode, onClose }) {
  const video = useRef(null), photoRef = useRef(null);
  const [err, setErr] = useState(null), [typing, setTyping] = useState(false), [typed, setTyped] = useState("");
  useEffect(() => {
    let stop = null, gone = false;
    loadScanner().then((S) => S.start(video.current, (c) => { if (!gone) { navigator.vibrate?.(40); onCode(c); } }))
      .then((s) => { if (gone) s?.(); else stop = s; })
      .catch((e) => { if (gone) return; const m = String(e?.name || e?.message || e); setErr(/NotAllowed|Permission/i.test(m) ? "Camera access is off. Allow it in Settings → Safari → Camera, or take a photo of the barcode instead." : /NotFound|Overconstrained/i.test(m) ? "No camera found. Take a photo or type the number instead." : e?.message || "Couldn't start the camera."); });
    return () => { gone = true; stop?.(); };
  }, []);
  const fromPhoto = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    const url = URL.createObjectURL(f);
    try { const S = await loadScanner(); onCode(await S.fromImage(url)); } catch (x) { setErr("Couldn't read a barcode in that photo. Get closer and keep it sharp, or type the number."); }
    URL.revokeObjectURL(url);
  };
  return (
    <div className="scan" role="dialog" aria-label="Scan a barcode">
      <video ref={video} className="scan-video" playsInline muted autoPlay />
      <div className="scan-shade" aria-hidden="true"><div className="scan-box"><i /><span className="scan-line" /></div></div>
      <div className="scan-top">
        <button className="btn subtle sm scan-x" onClick={onClose} aria-label="Close scanner"><Icon n="x" s={20} /></button>
        <div className="scan-hint">Point at the barcode on the package</div>
      </div>
      <div className="scan-bottom">
        {err && <div className="scan-err" role="alert">{err}</div>}
        {typing ? (
          <form className="scan-type" onSubmit={(e) => { e.preventDefault(); const c = typed.replace(/\D/g, ""); if (c.length >= 8) onCode(c); }}>
            <input className="input" inputMode="numeric" autoFocus placeholder="Barcode number" value={typed} onChange={(e) => setTyped(e.target.value)} />
            <button className="btn primary sm" disabled={typed.replace(/\D/g, "").length < 8}>Look up</button>
          </form>
        ) : (
          <div className="scan-alt">
            <button className="btn ghost sm" onClick={() => photoRef.current?.click()}><Icon n="camera" s={16} /> Photo</button>
            <button className="btn ghost sm" onClick={() => setTyping(true)}><Icon n="type" s={16} /> Type number</button>
          </div>
        )}
      </div>
      <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden onChange={fromPhoto} />
    </div>
  );
}

// After a scan: choose servings or grams, see the totals, add it.
export function ScannedFood({ prod, onAdd, onManual, onRescan }) {
  const hasS = !!prod.perServing, has100 = !!prod.per100;
  const [unit, setUnit] = useState(hasS ? "serving" : "g");
  const [amt, setAmt] = useState(hasS ? "1" : String(prod.servingG || 100));
  const a = parseFloat(amt);
  const base = unit === "serving" ? prod.perServing : prod.per100;
  const mult = unit === "serving" ? a : a / 100;
  const tot = base && a > 0 ? { kcal: base.kcal * mult, p: base.p * mult, c: base.c * mult, f: base.f * mult } : null;
  const label = prod.brand ? `${prod.brand} ${prod.name}` : prod.name;
  const add = () => {
    if (!tot) return;
    const suffix = unit === "serving" ? (a !== 1 ? ` ×${a}` : "") : ` (${a} g)`;
    onAdd({ name: label + suffix, kcal: Math.round(tot.kcal), p: +tot.p.toFixed(1), c: +tot.c.toFixed(1), f: +tot.f.toFixed(1), barcode: prod.code });
  };
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="scanned">
        {prod.image ? <img src={prod.image} alt="" /> : <div className="scanned-ph"><Icon n="nutrition" s={22} /></div>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{prod.name}</div>
          <div className="tiny muted">{[prod.brand, prod.servingLabel && `serving ${prod.servingLabel}`].filter(Boolean).join(" · ")}</div>
        </div>
      </div>
      {!hasS && !has100 ? (
        <>
          <div className="small muted">Found it, but its nutrition facts aren't in the database yet.</div>
          <button className="btn primary block" onClick={() => onManual(label)}>Enter from the label</button>
        </>
      ) : (
        <>
          <div className="row" style={{ gap: 8, alignItems: "flex-end" }}>
            <div style={{ width: 96 }}><label className="eyebrow" htmlFor="scan-amt">Amount</label><input id="scan-amt" className="input" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} /></div>
            <div className="seg" style={{ flex: 1 }}>
              {hasS && <button className={unit === "serving" ? "on" : ""} onClick={() => { setUnit("serving"); setAmt("1"); }}>Servings</button>}
              {has100 && <button className={unit === "g" ? "on" : ""} onClick={() => { setUnit("g"); setAmt(String(prod.servingG || 100)); }}>Grams</button>}
            </div>
          </div>
          {tot && <div className="scanned-tot">
            <div><b className="num">{Math.round(tot.kcal)}</b><span>kcal</span></div>
            <div><b className="num">{tot.p.toFixed(1)}</b><span>protein g</span></div>
            <div><b className="num">{tot.c.toFixed(1)}</b><span>carbs g</span></div>
            <div><b className="num">{tot.f.toFixed(1)}</b><span>fat g</span></div>
          </div>}
          <button className="btn primary block" disabled={!tot} onClick={add}>Add food</button>
          <div className="tiny muted">From Open Food Facts, a free database anyone can edit. Check against your label if something looks off.</div>
        </>
      )}
      <button className="btn ghost sm" onClick={onRescan}><Icon n="camera" s={15} /> Scan another</button>
    </div>
  );
}
