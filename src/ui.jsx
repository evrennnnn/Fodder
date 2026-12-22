import { ATTRS, GOALS, tierOf } from "./engine.js";
const { useState, useEffect, useRef, useMemo } = React;

const P = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  train: "M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11",
  progress: "M4 19V5M4 19h16M8 15l4-4 3 3 5-6",
  nutrition: "M12 7.6c-1.7-1.2-4.6-1.2-6 .9-1.9 2.8-.7 7.7 2 10.5 1.3 1.4 2.6 1.6 4 .8 1.4.8 2.7.6 4-.8 2.7-2.8 3.9-7.7 2-10.5-1.4-2.1-4.3-2.1-6-.9zM12 7.6c0-1.8.6-3.3 2-4.4",
  coach: "M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9zM5 16l.6 1.4L7 18l-1.4.6L5 20l-.6-1.4L3 18l1.4-.6z",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  plus: "M12 5v14M5 12h14", check: "M5 12.5l4.5 4.5L19 7.5", x: "M6 6l12 12M18 6 6 18",
  left: "M15 18l-6-6 6-6", right: "M9 18l6-6-6-6", down: "M6 9l6 6 6-6", up: "M6 15l6-6 6 6",
  timer: "M12 8v5l3 2M9 2h6M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16z", flame: "M12 22c4 0 7-2.8 7-7 0-3.5-2.5-6-4-8-.5 2-1.5 3-3 3 0-3-1-6-4-8 0 4-3 6-3 11 0 5 3 9 7 9z",
  trophy: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3",
  edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4", swap: "M7 7h13l-3-3M17 17H4l3 3", skip: "M5 5l9 7-9 7zM18 5v14",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-5M12 8h.01", trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-7 8-7s8 3 8 7", run: "M13 4a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0M7 21l3-6 3 2v5M10 15l1-6 4 2 3 1M11 9l-3 1-2 3",
  moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z", drop: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z",
  spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6",
  copy: "M8 8h12v12H8zM4 16V4h12", download: "M12 4v12M7 11l5 5 5-5M5 20h14", upload: "M12 20V8M7 13l5-5 5 5M5 4h14",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
  lock: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4", bolt: "M13 2 4 14h7l-1 8 9-12h-7z",
  scale: "M5 4h14l1 16H4zM12 8v3M9 9.5l3 1.5", list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01", more: "M5 12h.01M12 12h.01M19 12h.01",
  alert: "M12 3 2 20h20zM12 10v4M12 17h.01", target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
  trend: "M3 17l6-6 4 4 8-8M15 7h6v6",
  sticker: "M15 21H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v9zM15 21v-3.5a2.5 2.5 0 0 1 2.5-2.5H21M8.5 9.5h.01M15.5 9.5h.01M8.5 13.5c1.8 1.6 5.2 1.6 7 0",
  image: "M4 5h16v14H4zM4 16l4.5-4.5 4 4 3-3 4.5 4.5M15.5 9h.01",
  layout: "M4 4h16v16H4zM4 9.5h16M10 9.5V20",
  type: "M5 7V4.5h14V7M12 4.5v15M9 19.5h6",
  friends: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.4c2.1.7 3.5 2.8 3.5 5.6",
  heart: "M12 20.5S3.5 15.3 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8c0 6.1-8.5 11.3-8.5 11.3z",
  msg: "M4 5h16v11H9l-5 4z",
  send: "M4 12 20 4l-6 16-3-7zM11 13l9-9",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  camera: "M4 8h3l2-3h6l2 3h3v12H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  play: "M7 4.5v15l12.5-7.5z",
  pause: "M7 5v14M17 5v14",
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  sound: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11",
  mute: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5",
  barcode: "M4 6v12M7 6v12M10 6v12M13.5 6v12M16 6v12M20 6v12M2 4h3M2 20h3M19 4h3M19 20h3",
  adduser: "M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 20c0-3.6 2.9-6 6.5-6 1.4 0 2.7.4 3.7 1M18 14v6M15 17h6",
};
export function Icon({ n, s = 22, w = 1.8, style }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true">
      <path d={P[n]} />
    </svg>
  );
}

let silSeq = 0;
export function Silhouette() {
  const id = useMemo(() => "sg" + (++silSeq), []);
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--a)" stopOpacity=".55" />
          <stop offset="1" stopColor="var(--a)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d="M60 14c11 0 19 9 19 21 0 9-4 16-9 20l1 6c14 3 28 10 33 24 2 7 3 15 3 35H13c0-20 1-28 3-35 5-14 19-21 33-24l1-6c-5-4-9-11-9-20 0-12 8-21 19-21z" />
    </svg>
  );
}

// Faint Fodder mark printed into every card.
const MARK = '<g transform="translate(9 0) skewX(-10)"><rect x="30" y="24" width="13" height="54"></rect><polygon points="30,24 61,24 61,15 80,30.5 61,46 61,37 30,37"></polygon><rect x="30" y="49" width="22" height="11"></rect></g>';

// Crystal shard frame for Elite and Icon. Card units: card is 100 x 147; frame box spans x -32..132, y -32..178.
const FL = -32, FT = -32, FW = 164, FH = 210, FCX = 50, FCY = 73;
const FRAME_PAL = {
  elite: { stops: [[0, "#FFFFFF"], [0.3, "#C9B0FF"], [0.6, "#5B36C9"], [0.85, "#C9B0FF"], [1, "#FFFFFF"]], dark: "#170E33", mid: "#3A2380", glow: "rgba(201,176,255,.55)" },
  icon: { stops: [[0, "#FFFFFF"], [0.2, "#9FE7FF"], [0.4, "#D9C8FF"], [0.6, "#FFD6F2"], [0.8, "#9B72FF"], [1, "#FFFFFF"]], dark: "#22164A", mid: "#5B3FB8", glow: "rgba(255,255,255,.6)" },
};
function crystalSvg(tier, uid) {
  const p = FRAME_PAL[tier];
  const n = tier === "icon" ? 22 : 16;
  const [rl, rs] = tier === "icon" ? [102, 86] : [94, 82];
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (-90 + (i * 360) / n) * Math.PI / 180, r = i % 2 === 0 ? rl : rs;
    pts.push([FCX + r * 0.78 * Math.cos(a) - FL, FCY + r * Math.sin(a) - FT]);
  }
  const P = (arr) => arr.map(([x, y]) => x.toFixed(2) + "," + y.toFixed(2)).join(" ");
  const c = [FCX - FL, FCY - FT];
  const m = `url(#m${uid})`;
  let out = `<defs><linearGradient id="m${uid}" x1="0" y1="0" x2="1" y2="1">${p.stops.map(([o, col]) => `<stop offset="${o}" stop-color="${col}"/>`).join("")}</linearGradient>` +
    `<linearGradient id="d${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.mid}"/><stop offset="1" stop-color="${p.dark}"/></linearGradient></defs>`;
  out += `<polygon points="${P(pts)}" fill="url(#d${uid})" stroke="${m}" stroke-width="2.5" stroke-linejoin="round"/>`;
  for (let i = 0; i < n; i++) out += `<polygon points="${P([pts[i], pts[(i + 1) % n], c])}" fill="${m}" fill-opacity="${i % 2 === 0 ? ".55" : ".18"}"/>`;
  for (let i = 0; i < n; i += 2) out += `<line x1="${pts[i][0].toFixed(2)}" y1="${pts[i][1].toFixed(2)}" x2="${c[0]}" y2="${c[1]}" stroke="#fff" stroke-opacity=".25" stroke-width=".8"/>`;
  const border = [[13, -6], [87, -6], [106, 6], [106, 134], [50, 154], [-6, 134], [-6, 6]].map(([x, y]) => [x - FL, y - FT]);
  out += `<polygon points="${P(border)}" fill="none" stroke="${m}" stroke-width="4.5" stroke-linejoin="round"/>`;
  return { html: out, glow: p.glow };
}
let frameSeq = 0;

export function PlayerCard({ r, profile, level, width = 236, onClick, ovrOverride, shine = true, frame = true }) {
  const ovr = ovrOverride ?? r?.ovr ?? 0;
  const tier = tierOf(ovr);
  const framed = frame && (tier.k === "elite" || tier.k === "icon");
  const uid = useMemo(() => "f" + (++frameSeq), []);
  const fr = useMemo(() => (framed ? crystalSvg(tier.k, uid + tier.k) : null), [framed, tier.k, uid]);
  // A framed card shrinks so card + frame take about the same width as before.
  const w = framed ? Math.round(width * 0.74) : width;
  const cls = `pc ${tier.k} ${shine && (tier.k === "elite" || tier.k === "icon" || tier.k === "gold") ? "shine" : ""}`;
  const name = (profile?.name || "Player").split(" ")[0];
  const Tag = onClick ? "button" : "div";
  const card = (
    <Tag className={cls} style={{ "--w": w + "px" }} onClick={onClick} aria-label={`Player card: ${name}, overall ${ovr}, ${tier.name}`}>
      <div className="pc-in">
        <div className="pc-fx" aria-hidden="true">
          <svg className="pc-mark" viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: MARK }} />
        </div>
        <div className="pc-top">
          <div className="pc-ovr num">{ovr}</div>
          <div className="pc-pos">OVR</div>
          <div className="pc-tier">{tier.name}</div>
          {level != null && <div className="pc-lv">LV {level}</div>}
        </div>
        <div className="pc-av">{profile?.photo ? <img src={profile.photo} alt="" /> : <Silhouette />}</div>
        <div className="pc-name">{name}</div>
        <div className="pc-arch">{r?.archetype || "Prospect"}</div>
        <div className="pc-attrs">
          {ATTRS.map((a) => (
            <div key={a.k}>
              <b className="num">{r?.attrs?.[a.k]?.v ?? "–"}</b>
              <span>{a.ab}</span>
              {r?.attrs?.[a.k]?.status === "estimated" && <i title="Estimated">*</i>}
            </div>
          ))}
        </div>
        {r?.provisional && <div className="pc-prov">PROVISIONAL</div>}
      </div>
    </Tag>
  );
  if (!framed) return card;
  const u = w / 100;
  return (
    <div className={`pc-fr ${tier.k}`} style={{ width: FW * u, height: FH * u }}>
      <svg className="pc-frame" viewBox={`0 0 ${FW} ${FH}`} style={{ filter: `drop-shadow(0 0 ${(7 * u).toFixed(1)}px ${fr.glow})` }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: fr.html }} />
      <div style={{ position: "absolute", left: -FL * u, top: -FT * u }}>{card}</div>
    </div>
  );
}

// Panel that slides in from the right edge; tap outside or swipe it right to close.
export function SidePanel({ title, onClose, children }) {
  const [out, setOut] = useState(false);
  const close = () => { setOut(true); setTimeout(onClose, 220); };
  const start = useRef(null);
  useEffect(() => { const k = (e) => e.key === "Escape" && close(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
  return (
    <div className={"side-back" + (out ? " out" : "")} onClick={(e) => e.target === e.currentTarget && close()}>
      <aside className={"side-panel" + (out ? " out" : "")} role="dialog" aria-modal="true" aria-label={title}
        onTouchStart={(e) => { start.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (start.current != null && e.changedTouches[0].clientX - start.current > 80) close(); start.current = null; }}>
        <div className="side-h"><div className="h2">{title}</div><button className="btn subtle sm" onClick={close} aria-label="Close"><Icon n="x" s={18} /></button></div>
        <div className="side-body">{children}</div>
      </aside>
    </div>
  );
}

// Bottom sheet that follows the visible viewport so the iPhone keyboard never hides its actions.
export function Sheet({ onClose, title, children, action }) {
  const [vv, setVv] = useState(null);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const v = window.visualViewport;
    const f = () => v && setVv({ top: v.offsetTop, h: v.height });
    if (v) { f(); v.addEventListener("resize", f); v.addEventListener("scroll", f); }
    return () => { window.removeEventListener("keydown", k); if (v) { v.removeEventListener("resize", f); v.removeEventListener("scroll", f); } };
  }, [onClose]);
  const onFocus = (e) => { const t = e.target; if (t.matches && t.matches("input, textarea, select")) setTimeout(() => { try { t.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (er) {} }, 320); };
  return (
    <div className="sheet-bg" onClick={onClose} style={vv ? { top: vv.top, height: vv.h, bottom: "auto" } : null}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} onFocus={onFocus} role="dialog" aria-label={title}>
        <div className="sheet-head">
          <div className="grab" />
          {title && (
            <div className="between">
              <div className="h2" style={{ flex: 1, minWidth: 0 }}>{title}</div>
              {action && <button className="btn primary sm" onClick={action.onClick} disabled={action.disabled}>{action.label}</button>}
              <button className="iconbtn sm" onClick={onClose} aria-label="Close"><Icon n="x" s={18} /></button>
            </div>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

export function Overlay({ title, onBack, right, children }) {
  return (
    <div className="overlay">
      <div className="scroll">
        <div className="topbar">
          <button className="iconbtn" onClick={onBack} aria-label="Back"><Icon n="left" /></button>
          <div className="h2" style={{ flex: 1, textAlign: "center" }}>{title}</div>
          <div style={{ width: 40 }}>{right}</div>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Seg({ value, onChange, options }) {
  return (
    <div className="seg" role="tablist">
      {options.map(([v, l]) => (
        <button key={v} role="tab" aria-selected={value === v} className={value === v ? "on" : ""} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

export function Chips({ value, onChange, options, multi }) {
  const on = (v) => (multi ? value.includes(v) : value === v);
  const click = (v) => (multi ? onChange(on(v) ? value.filter((x) => x !== v) : [...value, v]) : onChange(v));
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      {options.map(([v, l]) => (
        <button key={v} className={"chip" + (on(v) ? " on" : "")} aria-pressed={on(v)} onClick={() => click(v)}>{l}</button>
      ))}
    </div>
  );
}

export function Field({ label, error, children, hint }) {
  return (
    <div className="field">
      {label && <label>{label}</label>}
      {children}
      {hint && !error && <div className="tiny muted">{hint}</div>}
      {error && <div className="errtxt">{error}</div>}
    </div>
  );
}

export function Bar({ v, max, over }) {
  const pct = max > 0 ? Math.min(100, (v / max) * 100) : 0;
  return <div className={"bar" + (over && v > max * 1.1 ? " over" : "")}><i style={{ width: pct + "%" }} /></div>;
}

export function Ring({ v, max, size = 132, stroke = 11, children }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, v / max) : 0;
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--bg2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={v > max * 1.1 ? "var(--warn)" : "var(--p)"} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: "stroke-dashoffset .6s" }} />
      </svg>
      <div className="c">{children}</div>
    </div>
  );
}

const niceTicks = (lo, hi, n = 3) => {
  if (hi === lo) { hi = lo + 1; lo = lo - 1; }
  const span = hi - lo, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || step0;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
  const t = []; for (let x = a; x <= b + step / 2; x += step) t.push(+x.toFixed(6));
  return t;
};
const fmt = (v) => (Math.abs(v) >= 10000 ? (v / 1000).toFixed(0) + "k" : Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + "k" : String(+v.toFixed(1)));
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

export function LineChart({ data, height = 150, unit = "", fmtX = (x) => x, yMin, yMax, empty }) {
  const [hi, setHi] = useState(null);
  const ref = useRef(null);
  if (!data || data.length < 2) return <div className="empty small">{empty || "Log at least two entries to see a trend."}</div>;
  const W = 340, H = height, L = 34, R = 10, T = 10, B = 22;
  const ys = data.map((d) => d.y);
  let lo = yMin ?? Math.min(...ys), hiV = yMax ?? Math.max(...ys);
  const pad = (hiV - lo) * 0.15 || 1;
  if (yMin == null) lo -= pad; if (yMax == null) hiV += pad;
  const ticks = niceTicks(lo, hiV, 3).filter((t) => t >= lo - 1e-9 && t <= hiV + 1e-9);
  const x = (i) => L + (i / (data.length - 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / (hiV - lo)) * (H - T - B);
  const path = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.y).toFixed(1)}`).join("");
  const area = path + `L${x(data.length - 1)},${H - B}L${x(0)},${H - B}Z`;
  const pick = (e) => {
    const rect = ref.current.getBoundingClientRect();
    const cx = ((e.touches ? e.touches[0].clientX : e.clientX) - rect.left) * (W / rect.width);
    setHi(Math.round(clampN(((cx - L) / (W - L - R)) * (data.length - 1), 0, data.length - 1)));
  };
  const last = data.length - 1;
  const show = hi ?? last;
  const labelIdx = [0, Math.floor(last / 2), last].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <div>
      <div className="chart-tip">{fmtX(data[show].x)}: <b>{fmt(data[show].y)}{unit}</b>{data[show].note ? <span> · {data[show].note}</span> : null}</div>
      <svg ref={ref} className="chart" viewBox={`0 0 ${W} ${H}`} onMouseMove={pick} onTouchStart={pick} onTouchMove={pick} onMouseLeave={() => setHi(null)}>
        <defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9B72FF" stopOpacity=".28" /><stop offset="1" stopColor="#9B72FF" stopOpacity="0" /></linearGradient></defs>
        {ticks.map((t) => (<g key={t}><line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} /><text x={L - 6} y={y(t) + 3.5} textAnchor="end">{fmt(t)}</text></g>))}
        <path d={area} fill="url(#lg)" />
        <path d={path} fill="none" stroke="#9B72FF" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {hi != null && <line x1={x(hi)} x2={x(hi)} y1={T} y2={H - B} stroke="var(--tx3)" strokeDasharray="3 3" />}
        <circle cx={x(show)} cy={y(data[show].y)} r="4.5" fill="#C4A8FF" stroke="var(--card)" strokeWidth="2" />
        {labelIdx.map((i) => (<text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === last ? "end" : "middle"}>{fmtX(data[i].x)}</text>))}
      </svg>
    </div>
  );
}

export function BarChart({ data, height = 130, unit = "", highlightLast = true, target }) {
  const [hi, setHi] = useState(null);
  if (!data || !data.length) return null;
  const W = 340, H = height, L = 30, R = 6, T = 10, B = 22;
  const max = Math.max(...data.map((d) => d.y), target || 0) || 1;
  const ticks = niceTicks(0, max, 2).filter((t) => t <= max * 1.25);
  const top = Math.max(max, ticks[ticks.length - 1]);
  const bw = (W - L - R) / data.length;
  const y = (v) => T + (1 - v / top) * (H - T - B);
  const show = hi ?? data.length - 1;
  return (
    <div>
      <div className="chart-tip">{data[show].label}: <b>{fmt(data[show].y)}{unit}</b></div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} onMouseLeave={() => setHi(null)}>
        {ticks.map((t) => (<g key={t}><line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} /><text x={L - 6} y={y(t) + 3.5} textAnchor="end">{fmt(t)}</text></g>))}
        {target ? <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="#C4A8FF" strokeDasharray="4 4" strokeWidth="1.2" /> : null}
        {data.map((d, i) => {
          const h = Math.max(d.y > 0 ? 3 : 0, H - B - y(d.y));
          const on = i === show;
          return (
            <g key={i} onMouseEnter={() => setHi(i)} onClick={() => setHi(i)} onTouchStart={() => setHi(i)} style={{ cursor: "pointer" }}>
              <rect x={L + i * bw} y={T} width={bw} height={H - T - B} fill="transparent" />
              <path d={roundTop(L + i * bw + bw * 0.18, H - B - h, bw * 0.64, h, Math.min(4, h))} fill={on || (highlightLast && i === data.length - 1 && hi == null) ? "#9B72FF" : "#4A3B78"} />
              <text x={L + i * bw + bw / 2} y={H - 6} textAnchor="middle">{d.short ?? d.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
function roundTop(x, y, w, h, r) {
  if (h <= 0) return "";
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function useInterval(fn, ms) {
  const r = useRef(fn); r.current = fn;
  useEffect(() => { if (ms == null) return; const id = setInterval(() => r.current(), ms); return () => clearInterval(id); }, [ms]);
}

export function useCountUp(from, to, ms = 1400) {
  const [v, setV] = useState(from);
  useEffect(() => {
    const t0 = performance.now(); let raf;
    const step = (t) => { const p = Math.min(1, (t - t0) / ms); const e = 1 - Math.pow(1 - p, 3); setV(Math.round(from + (to - from) * e)); if (p < 1) raf = requestAnimationFrame(step); };
    const d = setTimeout(() => (raf = requestAnimationFrame(step)), 500);
    return () => { clearTimeout(d); cancelAnimationFrame(raf); };
  }, [from, to]);
  return v;
}
