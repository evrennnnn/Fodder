// Workout share image: pick a template and background, drop stickers on it, then share the PNG.
// Everything is drawn on one canvas, so the preview is exactly the image that gets shared.
import { workoutStats, computePRs, completedSets, toDisp, e1rm, tierOf, ATTRS, weeklyTargetStreak, dayKey, weekStart, parseDay } from "./engine.js";
import { Icon, Sheet } from "./ui.jsx";
import { MARK } from "./logo.jsx";
import { useAccount, postSummary } from "./friends.jsx";

const { useState, useEffect, useRef, useMemo, useCallback } = React;

const FD = "Geist, -apple-system, system-ui, sans-serif";
const FM = "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
const PURPLE = "#9B72FF", LIGHT = "#C4A8FF", INK = "#0E0A18", TX = "#F4F2F8", TX2 = "#B4B1C0", BG = "#09090D";
const TIER_PAL = {
  bronze: { a: "#D49A6A", a2: "#6B3F25", b1: "#34241F", b2: "#141016" }, silver: { a: "#DCDFE8", a2: "#6E7182", b1: "#2E2E3A", b2: "#131219" },
  gold: { a: "#EDCB7E", a2: "#7B5F22", b1: "#3A2F1A", b2: "#151118" }, elite: { a: "#C4A8FF", a2: "#5B36C9", b1: "#301C66", b2: "#110B22" },
  icon: { a: "#FFFFFF", a2: "#9B72FF", b1: "#4B2E9E", b2: "#170E33" },
};

// ------------------------------------------------------------------ data
function shareData(state, r, w) {
  const u = state.profile.units;
  const st = workoutStats(w);
  const prs = computePRs(state.workouts).filter((x) => x.wid === w.id);
  const exercises = (w.exercises || []).map((ex) => {
    const ss = completedSets(ex);
    if (!ss.length) return null;
    const bw = ss.every((s) => !s.w);
    const top = bw ? ss.reduce((a, b) => (b.r > a.r ? b : a)) : ss.reduce((a, b) => (e1rm(b.w, b.r) > e1rm(a.w, a.r) ? b : a));
    return { name: ex.name, sets: ss.length, top: bw ? `${top.r} reps` : `${toDisp(top.w, u)} ${u} × ${top.r}`, pr: prs.some((p) => p.name === ex.name) };
  }).filter(Boolean);
  const ws = weekStart(new Date(w.startedAt)).getTime();
  const weekN = state.workouts.filter((x) => x.startedAt >= ws && x.startedAt <= w.startedAt).length;
  const vol = toDisp(st.volume, u);
  return {
    name: w.name || "Workout", date: new Date(w.startedAt), u,
    duration: st.duration, sets: st.sets, reps: st.reps, volume: Math.round(vol), prs, exercises,
    weekN, weekTarget: state.profile.daysPerWeek || 3, streakW: weeklyTargetStreak(state),
    ovr: r?.ovr ?? 0, tier: tierOf(r?.ovr ?? 0), player: (state.profile.name || "Player").split(" ")[0], archetype: r?.archetype || "Prospect",
    attrs: ATTRS.map((a) => ({ ab: a.ab, v: r?.attrs?.[a.k]?.v ?? "–" })),
  };
}
const num = (n) => Number(n).toLocaleString("en-US");
const dateLine = (d) => d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
const shortDate = (d) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }).toUpperCase();

// ------------------------------------------------------------------ canvas helpers
function txt(ctx, s, x, y, { size = 40, weight = 600, font = FD, color = TX, align = "left", track = 0, base = "alphabetic", max } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color; ctx.textBaseline = base;
  s = String(s);
  if (max) while (s.length > 3 && measure(ctx, s, size * track) > max) s = s.slice(0, -2) + "…";
  if (!track) { ctx.textAlign = align; ctx.fillText(s, x, y); return measure(ctx, s, 0); }
  const sp = size * track, wTot = measure(ctx, s, sp);
  let cx = align === "center" ? x - wTot / 2 : align === "right" ? x - wTot : x;
  ctx.textAlign = "left";
  for (const ch of s) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + sp; }
  return wTot;
}
function measure(ctx, s, sp) { let w = ctx.measureText(s).width; if (sp) w += sp * (s.length - 1); return w; }
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function poly(ctx, pts) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
const markImg = (() => { let img = null; return () => { if (!img) { img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(MARK.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" ')); } return img; }; })();
function logo(ctx, x, y, s, alpha = 1) { const im = markImg(); if (im.complete && im.naturalWidth) { ctx.save(); ctx.globalAlpha *= alpha; ctx.drawImage(im, x, y, s, s); ctx.restore(); } }
function wordmark(ctx, x, y, u, color = TX, align = "left") {
  const s = 54 * u;
  if (align === "center") { const tw = 0; ctx.font = `600 ${30 * u}px ${FD}`; const w = measure(ctx, "FODDER", 30 * u * 0.24) + s + 16 * u; x = x - w / 2; }
  logo(ctx, x, y - s * 0.78, s);
  txt(ctx, "FODDER", x + s + 16 * u, y - s * 0.24, { size: 30 * u, track: 0.24, color });
}
// dumbbell glyph like the app's Train icon
function dumbbell(ctx, cx, cy, s, color, lw) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = "round"; const k = s / 24;
  ctx.beginPath(); [[6.5, 6.5, 6.5, 17.5], [17.5, 6.5, 17.5, 17.5], [3, 9, 3, 15], [21, 9, 21, 15], [6.5, 12, 17.5, 12]].forEach(([a, b, c, d]) => { ctx.moveTo(cx + (a - 12) * k, cy + (b - 12) * k); ctx.lineTo(cx + (c - 12) * k, cy + (d - 12) * k); });
  ctx.stroke(); ctx.restore();
}

// ------------------------------------------------------------------ backgrounds
function drawBg(ctx, W, H, bg, photo) {
  ctx.clearRect(0, 0, W, H);
  if (bg === "clear") return;
  if (bg === "photo" && photo) {
    const s = Math.max(W / photo.width, H / photo.height), pw = photo.width * s, ph = photo.height * s;
    ctx.drawImage(photo, (W - pw) / 2, (H - ph) / 2, pw, ph);
    ctx.fillStyle = "rgba(9,9,13,.28)"; ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, H * 0.35, 0, H); g.addColorStop(0, "rgba(9,9,13,0)"); g.addColorStop(1, "rgba(9,9,13,.88)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const t = ctx.createLinearGradient(0, 0, 0, H * 0.22); t.addColorStop(0, "rgba(9,9,13,.55)"); t.addColorStop(1, "rgba(9,9,13,0)");
    ctx.fillStyle = t; ctx.fillRect(0, 0, W, H * 0.22);
    return;
  }
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  if (bg === "black") return;
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, "#1E1438"); g.addColorStop(0.55, "#0F0B1C"); g.addColorStop(1, BG);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const rg = ctx.createRadialGradient(W * 0.85, H * 0.08, 0, W * 0.85, H * 0.08, W * 0.9); rg.addColorStop(0, "rgba(155,114,255,.32)"); rg.addColorStop(1, "rgba(155,114,255,0)");
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = 0.045; logo(ctx, W * 0.42, H * 0.5, W * 0.9); ctx.restore();
}

// ------------------------------------------------------------------ templates
function tStats(ctx, W, H, d) {
  const u = W / 1080, post = H < 1600, pad = 84 * u;
  let y = post ? 120 * u : 190 * u;
  wordmark(ctx, pad, y, u);
  y += (post ? 120 : 190) * u;
  txt(ctx, dateLine(d.date), pad, y, { size: 30 * u, track: 0.16, color: LIGHT });
  y += (post ? 100 : 128) * u;
  txt(ctx, d.name.toUpperCase(), pad, y, { size: (post ? 104 : 124) * u, weight: 700, track: -0.01, max: W - pad * 2 });
  y += (post ? 46 : 66) * u;
  const cells = [["TIME", `${d.duration}`, "min"], ["VOLUME", num(d.volume), d.u], ["SETS", `${d.sets}`, `${d.reps} reps`], ["PRS", `${d.prs.length}`, d.prs.length === 1 ? "new best" : "new bests"]];
  const cw = (W - pad * 2 - 24 * u) / 2, ch = (post ? 170 : 200) * u;
  cells.forEach(([l, v, sub], i) => {
    const x = pad + (i % 2) * (cw + 24 * u), yy = y + Math.floor(i / 2) * (ch + 24 * u);
    ctx.fillStyle = "rgba(255,255,255,.06)"; rr(ctx, x, yy, cw, ch, 34 * u); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.10)"; ctx.lineWidth = 2 * u; ctx.stroke();
    txt(ctx, l, x + 36 * u, yy + 56 * u, { size: 24 * u, track: 0.2, color: TX2 });
    const vw = txt(ctx, v, x + 36 * u, yy + (post ? 132 : 150) * u, { size: (post ? 70 : 84) * u, weight: 600, track: -0.03, color: i === 3 && d.prs.length ? LIGHT : TX });
    txt(ctx, sub, x + 36 * u + vw + 14 * u, yy + (post ? 132 : 150) * u, { size: 26 * u, weight: 500, color: TX2 });
  });
  y += ch * 2 + 24 * u + (post ? 70 : 96) * u;
  const max = post ? 3 : 6;
  const list = d.exercises.slice(0, max);
  list.forEach((e, i) => {
    const yy = y + i * (post ? 64 : 76) * u;
    txt(ctx, e.name, pad, yy, { size: 32 * u, weight: 500, color: TX, max: W * 0.52 });
    if (e.pr) { ctx.fillStyle = PURPLE; rr(ctx, W - pad - 380 * u, yy - 28 * u, 66 * u, 36 * u, 10 * u); ctx.fill(); txt(ctx, "PR", W - pad - 347 * u, yy - 2 * u, { size: 20 * u, weight: 700, color: INK, align: "center", track: 0.1 }); }
    txt(ctx, e.top, W - pad, yy, { size: 30 * u, weight: 500, font: FM, color: TX2, align: "right" });
  });
  if (d.exercises.length > max) txt(ctx, `+${d.exercises.length - max} more`, pad, y + max * (post ? 64 : 76) * u, { size: 26 * u, color: TX2 });
  txt(ctx, `SESSION ${d.weekN} OF ${d.weekTarget} THIS WEEK`, pad, H - (post ? 70 : 150) * u, { size: 24 * u, track: 0.2, color: TX2 });
}

function tReceipt(ctx, W, H, d) {
  const u = W / 1080, post = H < 1600;
  const pw = W - 200 * u, px = 100 * u;
  const rows = d.exercises.slice(0, post ? 5 : 9);
  const lh = 58 * u;
  const ph = Math.min(H - 160 * u, (post ? 560 : 820) * u + rows.length * lh * 1.6);
  const py = (H - ph) / 2;
  // paper with zig-zag bottom
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 60 * u; ctx.shadowOffsetY = 24 * u;
  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + pw, py);
  const z = 22 * u; let x = px + pw; ctx.lineTo(px + pw, py + ph);
  let up = true; while (x > px) { x = Math.max(px, x - z); ctx.lineTo(x, py + ph + (up ? -z : 0)); up = !up; }
  ctx.closePath(); ctx.fillStyle = "#F4F2EE"; ctx.fill(); ctx.restore();
  const ink = "#16141C", dim = "#6E6A78", L = px + 64 * u, R = px + pw - 64 * u;
  let y = py + 110 * u;
  ctx.save(); ctx.globalAlpha = 1; logo(ctx, px + pw / 2 - 36 * u, y - 76 * u, 72 * u); ctx.restore();
  y += 40 * u;
  txt(ctx, "FODDER GYM CO.", px + pw / 2, y, { size: 34 * u, weight: 700, font: FM, color: ink, align: "center", track: 0.12 });
  y += 48 * u;
  txt(ctx, `${shortDate(d.date)}  ·  ${d.date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).toUpperCase()}`, px + pw / 2, y, { size: 24 * u, weight: 500, font: FM, color: dim, align: "center" });
  y += 40 * u;
  const dash = (yy) => { ctx.save(); ctx.strokeStyle = "#B9B5C2"; ctx.lineWidth = 3 * u; ctx.setLineDash([12 * u, 10 * u]); ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(R, yy); ctx.stroke(); ctx.restore(); };
  dash(y); y += 64 * u;
  txt(ctx, d.name.toUpperCase(), L, y, { size: 36 * u, weight: 700, font: FM, color: ink, max: R - L });
  y += 30 * u;
  rows.forEach((e) => {
    y += lh;
    txt(ctx, `${e.sets}× ${e.name.toUpperCase()}`, L, y, { size: 26 * u, weight: 500, font: FM, color: ink, max: (R - L) * 0.62 });
    txt(ctx, e.top.toUpperCase(), R, y, { size: 26 * u, weight: 500, font: FM, color: ink, align: "right" });
    if (e.pr) { y += 36 * u; txt(ctx, "  ** NEW PERSONAL BEST **", L, y, { size: 22 * u, weight: 600, font: FM, color: "#6B45D8" }); }
  });
  if (d.exercises.length > rows.length) { y += lh; txt(ctx, `+ ${d.exercises.length - rows.length} MORE`, L, y, { size: 24 * u, font: FM, color: dim }); }
  y += 48 * u; dash(y); y += 62 * u;
  [["TIME", `${d.duration} MIN`], ["SETS / REPS", `${d.sets} / ${d.reps}`], ["PRS", `${d.prs.length}`]].forEach(([a, b]) => { txt(ctx, a, L, y, { size: 26 * u, font: FM, weight: 500, color: dim }); txt(ctx, b, R, y, { size: 26 * u, font: FM, weight: 500, color: ink, align: "right" }); y += 50 * u; });
  y += 8 * u;
  txt(ctx, "TOTAL", L, y, { size: 40 * u, weight: 700, font: FM, color: ink }); txt(ctx, `${num(d.volume)} ${d.u.toUpperCase()}`, R, y, { size: 40 * u, weight: 700, font: FM, color: ink, align: "right" });
  y += 36 * u; dash(y); y += 70 * u;
  // barcode
  let bx = L + (R - L) * 0.18; const bw = (R - L) * 0.64; const seed = d.volume + d.sets * 7;
  for (let i = 0; bx < L + (R - L) * 0.18 + bw; i++) { const w = ((seed * (i + 3)) % 4 + 1) * 3 * u; ctx.fillStyle = ink; ctx.fillRect(bx, y - 50 * u, w, 70 * u); bx += w + ((seed + i) % 3 + 2) * 3 * u; }
  y += 66 * u;
  txt(ctx, "THANK YOU FOR LIFTING", px + pw / 2, y, { size: 22 * u, weight: 500, font: FM, color: dim, align: "center", track: 0.08 });
}

function drawPlayerCard(ctx, cx, top, cw, d) {
  const ch = cw / 0.68, x0 = cx - cw / 2, p = TIER_PAL[d.tier.k];
  const shape = [[0.15, 0], [0.85, 0], [1, 0.065], [1, 0.89], [0.5, 1], [0, 0.89], [0, 0.065]].map(([a, b]) => [x0 + a * cw, top + b * ch]);
  ctx.save(); ctx.shadowColor = d.tier.k === "icon" || d.tier.k === "elite" ? "rgba(155,114,255,.55)" : "rgba(0,0,0,.55)"; ctx.shadowBlur = cw * 0.14; ctx.shadowOffsetY = cw * 0.04;
  poly(ctx, shape); const eg = ctx.createLinearGradient(x0, top, x0 + cw, top + ch);
  [[0, p.a], [0.25, "#9FE7FF"], [0.5, p.a2], [0.72, "#FFD6F2"], [1, p.a]].forEach(([o, c]) => eg.addColorStop(o, c)); ctx.fillStyle = eg; ctx.fill(); ctx.restore();
  const k = cw * 0.011, inner = shape.map(([x, y]) => [cx + (x - cx) * (1 - 2 * k / cw), top + ch / 2 + (y - top - ch / 2) * (1 - 2 * k / ch)]);
  ctx.save(); poly(ctx, inner); ctx.clip();
  const bg = ctx.createLinearGradient(x0, top, x0 + cw * 0.4, top + ch); bg.addColorStop(0, p.b1); bg.addColorStop(0.8, p.b2); ctx.fillStyle = bg; ctx.fillRect(x0, top, cw, ch);
  const sh = ctx.createLinearGradient(x0, top, x0 + cw, top + ch * 0.6); sh.addColorStop(0.3, "rgba(255,255,255,0)"); sh.addColorStop(0.44, "rgba(255,255,255,.14)"); sh.addColorStop(0.6, "rgba(255,255,255,0)"); ctx.fillStyle = sh; ctx.fillRect(x0, top, cw, ch);
  ctx.globalAlpha = 0.08; logo(ctx, cx - cw * 0.3, top + ch * 0.24, cw * 0.6); ctx.globalAlpha = 1;
  ctx.restore();
  const u = cw / 100;
  txt(ctx, d.ovr, x0 + 19 * u, top + 30 * u, { size: 25 * u, weight: 500, font: FM, align: "center", track: -0.05 });
  txt(ctx, "OVR", x0 + 19 * u, top + 38 * u, { size: 6 * u, weight: 600, align: "center", track: 0.2 });
  txt(ctx, d.tier.name.toUpperCase(), x0 + 19 * u, top + 45 * u, { size: 4 * u, weight: 600, align: "center", track: 0.24, color: p.a });
  // silhouette
  ctx.save(); ctx.globalAlpha = 0.6; const sg = ctx.createLinearGradient(0, top + 12 * u, 0, top + 70 * u); sg.addColorStop(0, p.a); sg.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = sg;
  ctx.beginPath(); ctx.arc(x0 + 64 * u, top + 30 * u, 11 * u, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x0 + 40 * u, top + 72 * u); ctx.quadraticCurveTo(x0 + 42 * u, top + 45 * u, x0 + 64 * u, top + 44 * u); ctx.quadraticCurveTo(x0 + 86 * u, top + 45 * u, x0 + 88 * u, top + 72 * u); ctx.closePath(); ctx.fill(); ctx.restore();
  txt(ctx, d.player.toUpperCase(), cx, top + 85 * u, { size: 10 * u, weight: 600, align: "center", track: 0.14 });
  txt(ctx, d.archetype.toUpperCase(), cx, top + 92 * u, { size: 4.2 * u, weight: 600, align: "center", track: 0.24, color: p.a });
  ctx.fillStyle = "rgba(255,255,255,.06)"; rr(ctx, x0 + 11 * u, top + 96 * u, 78 * u, 27 * u, 3.4 * u); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.14)"; ctx.lineWidth = 0.3 * u; ctx.stroke();
  d.attrs.forEach((a, i) => { const ax = x0 + (i % 2 ? 55 : 18) * u, ay = top + (104 + Math.floor(i / 2) * 7.6) * u; const vw = txt(ctx, a.v, ax, ay, { size: 6.6 * u, weight: 500, font: FM }); txt(ctx, a.ab, ax + vw + 2.4 * u, ay, { size: 4.2 * u, weight: 600, track: 0.12, color: p.a }); });
}

function tCard(ctx, W, H, d) {
  const u = W / 1080, post = H < 1600;
  wordmark(ctx, W / 2, post ? 110 * u : 180 * u, u, TX, "center");
  const cw = (post ? 430 : 560) * u, top = (post ? 170 : 290) * u;
  drawPlayerCard(ctx, W / 2, top, cw, d);
  let y = top + cw / 0.68 + (post ? 110 : 160) * u;
  txt(ctx, `${d.name.toUpperCase()} · DONE`, W / 2, y, { size: (post ? 52 : 64) * u, weight: 700, align: "center", max: W - 160 * u });
  y += (post ? 56 : 72) * u;
  txt(ctx, dateLine(d.date), W / 2, y, { size: 26 * u, track: 0.16, color: LIGHT, align: "center" });
  y += (post ? 90 : 130) * u;
  const cols = [[`${d.duration}`, "MIN"], [num(d.volume), d.u.toUpperCase()], [`${d.sets}`, "SETS"], [`${d.prs.length}`, "PRS"]];
  cols.forEach(([v, l], i) => { const x = W / 2 + (i - 1.5) * 230 * u; txt(ctx, v, x, y, { size: 60 * u, weight: 600, align: "center", track: -0.03 }); txt(ctx, l, x, y + 44 * u, { size: 22 * u, track: 0.2, color: TX2, align: "center" }); });
}

function tHero(ctx, W, H, d) {
  const u = W / 1080, post = H < 1600, pad = 84 * u;
  wordmark(ctx, pad, post ? 120 * u : 190 * u, u);
  const cy = H * (post ? 0.5 : 0.47);
  txt(ctx, "TOTAL VOLUME", pad, cy - 230 * u, { size: 30 * u, track: 0.22, color: LIGHT });
  const v = num(d.volume);
  let size = 320 * u; ctx.font = `700 ${size}px ${FD}`; while (measure(ctx, v, -size * 0.04) > W - pad * 2 && size > 120 * u) { size -= 10 * u; ctx.font = `700 ${size}px ${FD}`; }
  ctx.save(); const g = ctx.createLinearGradient(0, cy - size, 0, cy); g.addColorStop(0, "#FFFFFF"); g.addColorStop(1, LIGHT);
  txt(ctx, v, pad, cy, { size, weight: 700, track: -0.04, color: g }); ctx.restore();
  txt(ctx, d.u === "lb" ? "POUNDS MOVED" : "KILOGRAMS MOVED", pad, cy + 80 * u, { size: 40 * u, weight: 600, track: 0.12 });
  let y = cy + (post ? 220 : 300) * u;
  ctx.fillStyle = "rgba(255,255,255,.14)"; ctx.fillRect(pad, y - 70 * u, W - pad * 2, 2 * u);
  [[d.name.toUpperCase(), "WORKOUT"], [`${d.duration} MIN`, "TIME"], [`${d.sets}`, "SETS"], [`${d.prs.length}`, "PRS"]].forEach(([a, b], i) => {
    const x = pad + i * ((W - pad * 2) / 4) + (i ? 40 * u : 0);
    txt(ctx, b, x, y - 10 * u, { size: 22 * u, track: 0.2, color: TX2 });
    txt(ctx, a, x, y + 44 * u, { size: 38 * u, weight: 600, font: i ? FM : FD, max: (W - pad * 2) / 4 - 10 * u });
  });
  // top lifts underneath
  const top = d.exercises.slice(0, post ? 2 : 4);
  if (top.length) {
    y += (post ? 130 : 170) * u;
    txt(ctx, "TOP LIFTS", pad, y, { size: 22 * u, track: 0.2, color: LIGHT });
    top.forEach((e, i) => {
      const yy = y + (64 + i * 68) * u;
      txt(ctx, e.name, pad, yy, { size: 34 * u, weight: 500, max: W * 0.5 });
      if (e.pr) { ctx.fillStyle = PURPLE; rr(ctx, W - pad - 370 * u, yy - 28 * u, 66 * u, 36 * u, 10 * u); ctx.fill(); txt(ctx, "PR", W - pad - 337 * u, yy - 2 * u, { size: 20 * u, weight: 700, color: INK, align: "center", track: 0.1 }); }
      txt(ctx, e.top, W - pad, yy, { size: 32 * u, weight: 500, font: FM, color: TX2, align: "right" });
    });
  }
  txt(ctx, dateLine(d.date), pad, H - (post ? 70 : 150) * u, { size: 24 * u, track: 0.2, color: TX2 });
}

export const TEMPLATES = [["stats", "Stats", tStats], ["receipt", "Receipt", tReceipt], ["card", "Card", tCard], ["hero", "Big number", tHero]];

// ------------------------------------------------------------------ stickers (drawn around 0,0; w/h are their base box)
function badge(ctx, w, h, fill, stroke) { rr(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 6; ctx.stroke(); } }
function starburst(ctx, r1, r2, n) { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n - Math.PI / 2, r = i % 2 ? r2 : r1; i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); }
function flame(ctx, s) { ctx.beginPath(); ctx.moveTo(0, s); ctx.bezierCurveTo(s * 0.78, s, s * 0.95, s * 0.35, s * 0.62, -s * 0.15); ctx.bezierCurveTo(s * 0.5, s * 0.15, s * 0.3, s * 0.2, s * 0.22, s * 0.05); ctx.bezierCurveTo(s * 0.3, -s * 0.4, s * 0.05, -s * 0.8, -s * 0.1, -s); ctx.bezierCurveTo(-s * 0.05, -s * 0.5, -s * 0.85, -s * 0.2, -s * 0.72, s * 0.35); ctx.bezierCurveTo(-s * 0.62, s * 0.8, -s * 0.3, s, 0, s); ctx.closePath(); }

export const STICKERS = [
  { id: "pr", label: "New PR", w: 300, h: 300, draw(ctx, d) {
    starburst(ctx, 150, 122, 16); const g = ctx.createLinearGradient(-150, -150, 150, 150); g.addColorStop(0, "#D9C8FF"); g.addColorStop(1, PURPLE); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
    txt(ctx, "NEW", 0, -22, { size: 50, weight: 700, color: INK, align: "center", track: 0.08 });
    txt(ctx, "PR", 0, 58, { size: 104, weight: 800, color: INK, align: "center", track: -0.02 });
    if (d.prs.length > 1) txt(ctx, `×${d.prs.length}`, 0, 100, { size: 34, weight: 700, color: INK, align: "center", font: FM });
  } },
  { id: "done", label: "Done", w: 360, h: 120, draw(ctx) {
    badge(ctx, 360, 120, TX); txt(ctx, "DONE", 30, 0, { size: 60, weight: 800, color: INK, align: "center", track: 0.06, base: "middle" });
    ctx.save(); ctx.translate(-112, 0); ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.fillStyle = PURPLE; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(-15, 1); ctx.lineTo(-4, 13); ctx.lineTo(17, -11); ctx.stroke(); ctx.restore();
  } },
  { id: "day", label: "Workout name", w: 520, h: 130, draw(ctx, d) {
    ctx.save(); ctx.rotate(-0.03); ctx.fillStyle = PURPLE; ctx.beginPath(); ctx.moveTo(-250, -58); ctx.lineTo(260, -62); ctx.lineTo(250, 58); ctx.lineTo(-260, 62); ctx.closePath(); ctx.fill();
    txt(ctx, d.name.toUpperCase(), 0, 4, { size: 70, weight: 800, color: INK, align: "center", track: 0.04, base: "middle", max: 470 }); ctx.restore();
  } },
  { id: "streak", label: "Streak", w: 420, h: 150, draw(ctx, d) {
    badge(ctx, 420, 150, "rgba(14,10,24,.92)", PURPLE);
    ctx.save(); ctx.translate(-138, 4); flame(ctx, 46); const g = ctx.createLinearGradient(0, -46, 0, 46); g.addColorStop(0, "#FFD6F2"); g.addColorStop(1, PURPLE); ctx.fillStyle = g; ctx.fill(); ctx.restore();
    const n = Math.max(1, d.streakW);
    txt(ctx, `${n} WEEK${n > 1 ? "S" : ""}`, 40, -10, { size: 50, weight: 700, align: "center", font: FD });
    txt(ctx, "ON TARGET", 40, 40, { size: 26, weight: 600, align: "center", track: 0.2, color: LIGHT });
  } },
  { id: "ovr", label: "Rating", w: 230, h: 270, draw(ctx, d) {
    const p = TIER_PAL[d.tier.k]; const pts = [[-80, -135], [80, -135], [115, -110], [115, 80], [0, 135], [-115, 80], [-115, -110]];
    poly(ctx, pts); const g = ctx.createLinearGradient(-115, -135, 115, 135); g.addColorStop(0, p.a); g.addColorStop(0.5, p.a2); g.addColorStop(1, p.a); ctx.fillStyle = g; ctx.fill();
    poly(ctx, pts.map(([x, y]) => [x * 0.93, y * 0.95])); const b = ctx.createLinearGradient(0, -135, 0, 135); b.addColorStop(0, p.b1); b.addColorStop(1, p.b2); ctx.fillStyle = b; ctx.fill();
    txt(ctx, d.ovr, 0, 20, { size: 110, weight: 500, font: FM, align: "center", track: -0.05 });
    txt(ctx, "OVR", 0, 62, { size: 26, weight: 600, align: "center", track: 0.22 });
    txt(ctx, d.tier.name.toUpperCase(), 0, -70, { size: 22, weight: 600, align: "center", track: 0.24, color: p.a });
  } },
  { id: "volume", label: "Volume", w: 480, h: 150, draw(ctx, d) {
    badge(ctx, 480, 150, TX);
    txt(ctx, num(d.volume), 0, -6, { size: 64, weight: 700, color: INK, align: "center", track: -0.03 });
    txt(ctx, `${d.u.toUpperCase()} MOVED`, 0, 44, { size: 26, weight: 700, color: "#5B36C9", align: "center", track: 0.2 });
  } },
  { id: "time", label: "Time", w: 330, h: 120, draw(ctx, d) {
    badge(ctx, 330, 120, "rgba(14,10,24,.92)", "rgba(255,255,255,.5)");
    ctx.save(); ctx.translate(-100, 0); ctx.strokeStyle = LIGHT; ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, 0); ctx.lineTo(12, 9); ctx.stroke(); ctx.restore();
    txt(ctx, `${d.duration} MIN`, 34, 2, { size: 54, weight: 600, font: FM, align: "center", base: "middle", track: -0.03 });
  } },
  { id: "date", label: "Date", w: 380, h: 110, draw(ctx, d) {
    ctx.save(); ctx.rotate(0.04); ctx.fillStyle = "#F4F2EE"; ctx.fillRect(-190, -55, 380, 110); ctx.fillStyle = "rgba(155,114,255,.35)"; ctx.fillRect(-190, -55, 380, 14);
    txt(ctx, shortDate(d.date), 0, 10, { size: 46, weight: 600, font: FM, color: INK, align: "center", base: "middle" }); ctx.restore();
  } },
  { id: "earned", label: "Earned", w: 340, h: 340, draw(ctx) {
    ctx.save(); ctx.rotate(-0.14); ctx.strokeStyle = LIGHT; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, 160, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 140, 0, Math.PI * 2); ctx.stroke();
    txt(ctx, "EARNED", 0, 20, { size: 54, weight: 800, color: LIGHT, align: "center", track: 0.04 });
    txt(ctx, "NOT GIVEN", 0, 66, { size: 24, weight: 700, color: LIGHT, align: "center", track: 0.24 });
    for (const a of [-1, 1]) { ctx.save(); ctx.translate(a * 70, -70); starburst(ctx, 18, 7, 4); ctx.fillStyle = LIGHT; ctx.fill(); ctx.restore(); }
    ctx.restore();
  } },
  { id: "builtnotborn", label: "Built, not born", w: 560, h: 120, draw(ctx) {
    txt(ctx, "BUILT, NOT BORN.", 0, 22, { size: 64, weight: 800, align: "center", track: 0.02, color: TX });
    ctx.fillStyle = PURPLE; ctx.fillRect(-250, 44, 500, 10);
  } },
  { id: "onemore", label: "One more rep", w: 470, h: 120, draw(ctx) {
    badge(ctx, 470, 120, PURPLE); txt(ctx, "ONE MORE REP", 0, 2, { size: 52, weight: 800, color: INK, align: "center", track: 0.06, base: "middle" });
  } },
  { id: "dumbbell", label: "Dumbbell", w: 220, h: 220, draw(ctx) {
    ctx.beginPath(); ctx.arc(0, 0, 105, 0, Math.PI * 2); const g = ctx.createLinearGradient(-105, -105, 105, 105); g.addColorStop(0, "#B99BFF"); g.addColorStop(1, "#7F55F0"); ctx.fillStyle = g; ctx.fill();
    dumbbell(ctx, 0, 0, 130, INK, 15);
  } },
  { id: "bolt", label: "Bolt", w: 180, h: 260, draw(ctx) {
    poly(ctx, [[22, -125], [-80, 18], [-8, 18], [-26, 125], [80, -22], [8, -22]]); const g = ctx.createLinearGradient(0, -125, 0, 125); g.addColorStop(0, "#FFFFFF"); g.addColorStop(1, LIGHT); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.lineJoin = "round"; ctx.stroke();
  } },
  { id: "sparkle", label: "Sparkle", w: 220, h: 220, draw(ctx) {
    starburst(ctx, 105, 22, 4); ctx.fillStyle = TX; ctx.fill(); ctx.save(); ctx.translate(70, -70); starburst(ctx, 32, 8, 4); ctx.fillStyle = LIGHT; ctx.fill(); ctx.restore();
  } },
  { id: "logo", label: "Fodder", w: 200, h: 200, draw(ctx) { logo(ctx, -100, -100, 200); } },
];

// ------------------------------------------------------------------ text boxes
export const TEXT_FONTS = [
  ["clean", "Clean", "700", FD, false],
  ["bold", "Bold", "800", "'Avenir Next Condensed', 'Arial Narrow', Impact, sans-serif", true],
  ["mono", "Mono", "600", FM, false],
  ["serif", "Serif", "italic 600", "'New York', ui-serif, Georgia, 'Times New Roman', serif", false],
  ["script", "Script", "400", "'Snell Roundhand', 'Brush Script MT', 'Segoe Script', cursive", false],
];
export const TEXT_COLORS = ["#FFFFFF", "#C4A8FF", "#9B72FF", "#0E0A18", "#FFD6F2", "#9FE7FF", "#EDCB7E"];
const TSIZE = 96, measureCtx = (() => { let c; return () => (c || (c = document.createElement("canvas").getContext("2d"))); })();
const fontOf = (k) => TEXT_FONTS.find((f) => f[0] === k) || TEXT_FONTS[0];
const isDark = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 128; };
function textDef(it) {
  const [, , weight, family, upper] = fontOf(it.font);
  const lines = String(it.text || " ").split("\n").map((l) => (upper ? l.toUpperCase() : l));
  const ctx = measureCtx(); ctx.font = `${weight} ${TSIZE}px ${family}`;
  const lh = TSIZE * 1.15, tw = Math.max(40, ...lines.map((l) => ctx.measureText(l).width));
  const px = it.box ? 40 : 8, py = it.box ? 22 : 4;
  const w = tw + px * 2, h = lines.length * lh + py * 2;
  return {
    w, h, draw(ctx) {
      if (it.box) { rr(ctx, -w / 2, -h / 2, w, h, 26); ctx.fillStyle = it.color; ctx.fill(); }
      ctx.font = `${weight} ${TSIZE}px ${family}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = it.box ? (isDark(it.color) ? "#FFFFFF" : INK) : it.color;
      if (!it.box) { ctx.shadowColor = isDark(it.color) ? "rgba(255,255,255,.25)" : "rgba(0,0,0,.45)"; ctx.shadowBlur = 18; }
      lines.forEach((l, i) => ctx.fillText(l, 0, -h / 2 + py + lh * (i + 0.5) + TSIZE * 0.04));
      ctx.shadowBlur = 0;
    },
  };
}
const defOf = (s) => (s.id === "text" ? textDef(s) : STICKERS.find((x) => x.id === s.id));

// ------------------------------------------------------------------ render
function render(ctx, W, H, cfg, d, photo, selected) {
  drawBg(ctx, W, H, cfg.bg, photo);
  TEMPLATES.find((t) => t[0] === cfg.tpl)[2](ctx, W, H, d);
  cfg.stickers.forEach((s, i) => {
    const def = defOf(s); if (!def) return;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.r); ctx.scale(s.s, s.s);
    def.draw(ctx, d);
    if (i === selected) { ctx.setLineDash([16 / s.s, 12 / s.s]); ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 4 / s.s; ctx.strokeRect(-def.w / 2 - 14 / s.s, -def.h / 2 - 14 / s.s, def.w + 28 / s.s, def.h + 28 / s.s); }
    ctx.restore();
  });
}
function hit(cfg, x, y) {
  for (let i = cfg.stickers.length - 1; i >= 0; i--) {
    const s = cfg.stickers[i], def = defOf(s); if (!def) continue;
    const dx = x - s.x, dy = y - s.y, c = Math.cos(-s.r), sn = Math.sin(-s.r);
    const lx = (dx * c - dy * sn) / s.s, ly = (dx * sn + dy * c) / s.s;
    if (Math.abs(lx) <= def.w / 2 + 20 && Math.abs(ly) <= def.h / 2 + 20) return i;
  }
  return -1;
}

function StickerThumb({ def, d }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current, ctx = c.getContext("2d"), S = 120; c.width = S * 2; c.height = S * 2;
    const k = Math.min((S * 2 * 0.82) / def.w, (S * 2 * 0.82) / def.h);
    const draw = () => { ctx.clearRect(0, 0, S * 2, S * 2); ctx.save(); ctx.translate(S, S); ctx.scale(k, k); def.draw(ctx, d); ctx.restore(); };
    draw(); const t = setTimeout(draw, 400); return () => clearTimeout(t);
  }, [def, d]);
  return <canvas ref={ref} style={{ width: 60, height: 60 }} aria-hidden="true" />;
}

const FORMATS = [["story", "Story", 1080, 1920], ["post", "Post", 1080, 1350]];
const BGS = [["photo", "Your photo"], ["dark", "Purple"], ["black", "Black"], ["clear", "Clear (see-through)"]];

export function ShareComposer({ state, r, wid, fresh, onClose, toast, onPosted }) {
  const acct = useAccount(false);
  const me = acct.auth?.profile;
  const [postOpen, setPostOpen] = useState(null); // jpeg data url while the post sheet is open
  const w = state.workouts.find((x) => x.id === wid);
  const d = useMemo(() => (w ? shareData(state, r, w) : null), [w, state, r]);
  const [cfg, setCfg] = useState(() => ({ fmt: "story", tpl: "hero", bg: "dark", stickers: [] }));
  const [sel, setSel] = useState(-1);
  const [panel, setPanel] = useState(null); // "preset" | "stickers" | "text" | "bg"
  const [tDraft, setTDraft] = useState({ text: "", font: "clean", color: "#FFFFFF", box: false });
  const [tEdit, setTEdit] = useState(-1); // index of the text box being edited, or -1 for a new one
  const [fmtOpen, setFmtOpen] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const canvasRef = useRef(null), fileRef = useRef(null), camRef = useRef(null);
  const [, , W, H] = FORMATS.find((f) => f[0] === cfg.fmt);

  // first PR sticker is added for you when there's a PR
  useEffect(() => {
    let ok = true;
    Promise.all([document.fonts?.load(`600 40px Geist`), document.fonts?.load(`500 40px 'Geist Mono'`), document.fonts?.load(`800 40px Geist`)].filter(Boolean)).catch(() => {}).then(() => ok && setFontsReady(true));
    const im = markImg(); if (!im.complete) im.onload = () => ok && setFontsReady((v) => v);
    const t = setTimeout(() => ok && setFontsReady(true), 1200);
    return () => { ok = false; clearTimeout(t); };
  }, []);
  const [tick, setTick] = useState(0);
  useEffect(() => { const im = markImg(); if (!im.complete) im.onload = () => setTick((t) => t + 1); }, []);

  useEffect(() => {
    const c = canvasRef.current; if (!c || !d) return;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    render(c.getContext("2d"), W, H, cfg, d, photo, sel);
  }, [cfg, d, photo, sel, W, H, fontsReady, tick]);

  // keep stickers on the canvas when switching format
  const setFmt = (f) => { const nh = FORMATS.find((x) => x[0] === f)[3]; setCfg((c) => ({ ...c, fmt: f, stickers: c.stickers.map((s) => ({ ...s, y: Math.min(nh - 60, s.y * (nh / H)) })) })); };

  // ---- gestures: drag one finger, pinch/rotate with two
  const pts = useRef(new Map()), g = useRef(null);
  const toCanvas = (e) => { const b = canvasRef.current.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * H]; };
  const onDown = (e) => {
    canvasRef.current.setPointerCapture?.(e.pointerId);
    const p = toCanvas(e); pts.current.set(e.pointerId, p);
    if (pts.current.size === 1) {
      const i = hit(cfg, p[0], p[1]); setSel(i);
      if (i >= 0) { const s = cfg.stickers[i]; g.current = { mode: "drag", i, ox: p[0] - s.x, oy: p[1] - s.y }; }
      else g.current = null;
    } else if (pts.current.size === 2 && (g.current?.i ?? sel) >= 0) {
      const si = g.current?.i ?? sel;
      const [a, b] = [...pts.current.values()]; const s = cfg.stickers[si]; if (!s) return;
      g.current = { mode: "pinch", i: si, d0: Math.hypot(b[0] - a[0], b[1] - a[1]), a0: Math.atan2(b[1] - a[1], b[0] - a[0]), s0: s.s, r0: s.r };
    }
  };
  const onMove = (e) => {
    if (!pts.current.has(e.pointerId)) return;
    const p = toCanvas(e); pts.current.set(e.pointerId, p);
    const G = g.current; if (!G) return;
    if (G.mode === "drag" && pts.current.size === 1) setCfg((c) => ({ ...c, stickers: c.stickers.map((s, i) => (i === G.i ? { ...s, x: Math.max(0, Math.min(W, p[0] - G.ox)), y: Math.max(0, Math.min(H, p[1] - G.oy)) } : s)) }));
    if (G.mode === "pinch" && pts.current.size === 2) {
      const [a, b] = [...pts.current.values()]; const dd = Math.hypot(b[0] - a[0], b[1] - a[1]), aa = Math.atan2(b[1] - a[1], b[0] - a[0]);
      setCfg((c) => ({ ...c, stickers: c.stickers.map((s, i) => (i === G.i ? { ...s, s: Math.max(0.25, Math.min(4, G.s0 * (dd / G.d0))), r: G.r0 + (aa - G.a0) } : s)) }));
    }
  };
  const onUp = (e) => { pts.current.delete(e.pointerId); if (pts.current.size < 2 && g.current?.mode === "pinch") g.current = null; if (!pts.current.size) g.current = null; };

  const addSticker = (id) => {
    const n = cfg.stickers.length;
    const spots = [[0.5, 0.6], [0.28, 0.78], [0.72, 0.74], [0.5, 0.9], [0.26, 0.42], [0.74, 0.4], [0.5, 0.3]];
    const [fx, fy] = spots[n % spots.length];
    setCfg((c) => ({ ...c, stickers: [...c.stickers, { id, x: W * fx, y: H * fy, s: 0.85, r: ((n % 3) - 1) * 0.08 }] }));
    setSel(n);
  };
  const placeText = () => {
    const t = tDraft.text.trim(); if (!t) return;
    if (tEdit >= 0) { setCfg((c) => ({ ...c, stickers: c.stickers.map((x, i) => (i === tEdit ? { ...x, ...tDraft, text: t } : x)) })); }
    else { const n = cfg.stickers.length; setCfg((c) => ({ ...c, stickers: [...c.stickers, { id: "text", ...tDraft, text: t, x: W / 2, y: H * 0.18, s: 0.8, r: 0 }] })); setSel(n); }
    setPanel(null); setTEdit(-1); setTDraft((x) => ({ ...x, text: "" }));
  };
  // live-update the box while editing an existing one
  const setT = (patch) => { setTDraft((x) => { const nx = { ...x, ...patch }; if (tEdit >= 0 && nx.text.trim()) setCfg((c) => ({ ...c, stickers: c.stickers.map((y, i) => (i === tEdit ? { ...y, ...nx } : y)) })); return nx; }); };
  const editText = () => { const it = cfg.stickers[sel]; setTDraft({ text: it.text, font: it.font, color: it.color, box: !!it.box }); setTEdit(sel); setPanel("text"); setSel(-1); };
  const mod = (fn) => setCfg((c) => ({ ...c, stickers: c.stickers.map((s, i) => (i === sel ? fn(s) : s)) }));
  const remove = () => { setCfg((c) => ({ ...c, stickers: c.stickers.filter((_, i) => i !== sel) })); setSel(-1); };

  const pickPhoto = (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    const url = URL.createObjectURL(f); const im = new Image();
    im.onload = () => { setPhoto(im); setCfg((c) => ({ ...c, bg: "photo" })); };
    im.onerror = () => toast?.({ text: "Couldn't open that photo." });
    im.src = url;
  };
  const setBg = (b) => { if (b === "photo" && !photo) { fileRef.current?.click(); return; } setCfg((c) => ({ ...c, bg: b })); };

  // smaller JPEG for posts (fits in one Firestore document)
  const exportJpeg = () => {
    const k = 720 / W, c = document.createElement("canvas"); c.width = 720; c.height = Math.round(H * k);
    const ctx = c.getContext("2d"); ctx.fillStyle = BG; ctx.fillRect(0, 0, c.width, c.height);
    ctx.save(); ctx.scale(k, k); render(ctx, W, H, cfg, d, photo, -1); ctx.restore();
    for (const q of [0.82, 0.72, 0.6, 0.48]) { const u = c.toDataURL("image/jpeg", q); if (u.length < 900000) return u; }
    return c.toDataURL("image/jpeg", 0.38);
  };
  const exportBlob = () => new Promise((res) => {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    render(c.getContext("2d"), W, H, cfg, d, photo, -1);
    c.toBlob((b) => res(b), "image/png");
  });
  const share = async () => {
    if (busy) return; setBusy(true);
    try {
      const blob = await exportBlob(); if (!blob) throw new Error("render");
      const file = new File([blob], `fodder-${dayKey(d.date)}-${d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); } catch (err) { if (err?.name !== "AbortError") throw err; }
      } else {
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        toast?.({ text: "Image downloaded." });
      }
    } catch (err) { toast?.({ text: "Couldn't make the image. Try again." }); }
    setBusy(false);
  };

  if (!w || !d) return null;
  const selDef = sel >= 0 && !panel ? cfg.stickers[sel] : null;
  const toggle = (p) => { setPanel((cur) => (cur === p ? null : p)); setFmtOpen(false); setSel(-1); if (p === "text") { setTEdit(-1); setTDraft((x) => ({ ...x, text: "" })); } };
  return (
    <div className="overlay share">
      <div className="share-top">
        <button className="btn subtle sm" onClick={onClose}>{fresh ? "Not now" : "Close"}</button>
        <div className="share-fmt">
          <button className="share-fmt-btn" onClick={() => setFmtOpen(!fmtOpen)} aria-expanded={fmtOpen} aria-haspopup="menu">
            {FORMATS.find((f) => f[0] === cfg.fmt)[1]} <Icon n="down" s={16} />
          </button>
          {fmtOpen && (
            <div className="share-fmt-menu" role="menu">
              {FORMATS.map(([k, l, fw, fh]) => (
                <button key={k} role="menuitemradio" aria-checked={cfg.fmt === k} className={cfg.fmt === k ? "on" : ""} onClick={() => { setFmt(k); setFmtOpen(false); }}>
                  <span className="share-fmt-shape" style={{ aspectRatio: `${fw} / ${fh}` }} />
                  <span><b>{l}</b><small>{k === "story" ? "9:16 · Instagram & TikTok stories" : "4:5 · Feed posts"}</small></span>
                  {cfg.fmt === k && <Icon n="check" s={16} />}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="share-acts">
          {me ? <>
            <button className="btn ghost sm share-ic" onClick={share} disabled={busy} aria-label="Share image"><Icon n="upload" s={18} /></button>
            <button className="btn primary sm" onClick={() => { setSel(-1); setPanel(null); setPostOpen(exportJpeg()); }}>Post</button>
          </> : <button className="btn primary sm" onClick={share} disabled={busy}><Icon n="upload" s={16} /> Share</button>}
        </div>
      </div>

      <div className="share-body">
        <div className="share-stage" onPointerDown={(e) => { if (panel || fmtOpen) { setPanel(null); setFmtOpen(false); return; } if (e.target === e.currentTarget) setSel(-1); }}>
          <canvas ref={canvasRef} className={"share-canvas" + (cfg.bg === "clear" ? " clear" : "")}
            onPointerDown={(e) => { if (panel || fmtOpen) return; e.stopPropagation(); onDown(e); }} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
            aria-label="Workout image preview. Drag stickers to move them; pinch to resize and rotate." />
        </div>

        <div className={"share-drawer" + (panel ? " open" : "")} aria-hidden={!panel}>
          <div className="share-drawer-in">
            {panel === "stickers" && (
              <>
                <div className="share-drawer-h">Stickers</div>
                <div className="share-grid">
                  {STICKERS.map((s) => <button key={s.id} className="share-sticker" onClick={() => addSticker(s.id)} aria-label={`Add ${s.label} sticker`}><StickerThumb def={s} d={d} /></button>)}
                </div>
                <div className="tiny muted share-hint">Tap to add. Drag to move, pinch to resize or rotate.</div>
              </>
            )}
            {panel === "text" && (
              <>
                <div className="share-drawer-h">{tEdit >= 0 ? "Edit text" : "Text"}</div>
                <textarea className="input share-ta" rows={3} maxLength={80} placeholder="Type something" value={tDraft.text} onChange={(e) => setT({ text: e.target.value })} />
                <div className="share-sub">Font</div>
                <div className="share-fonts">
                  {TEXT_FONTS.map(([k, l, wt, fam, up]) => (
                    <button key={k} className={"share-font" + (tDraft.font === k ? " on" : "")} onClick={() => setT({ font: k })} style={{ fontFamily: fam, fontWeight: wt.replace("italic ", ""), fontStyle: wt.includes("italic") ? "italic" : "normal", textTransform: up ? "uppercase" : "none" }}>{l}</button>
                  ))}
                </div>
                <div className="share-sub">Colour</div>
                <div className="share-colors">
                  {TEXT_COLORS.map((c) => <button key={c} className={"share-color" + (tDraft.color === c ? " on" : "")} style={{ background: c }} onClick={() => setT({ color: c })} aria-label={`Colour ${c}`} />)}
                </div>
                <div className="share-sub">Style</div>
                <div className="share-fonts two">
                  <button className={"share-font" + (!tDraft.box ? " on" : "")} onClick={() => setT({ box: false })}>Plain</button>
                  <button className={"share-font" + (tDraft.box ? " on" : "")} onClick={() => setT({ box: true })}>Box</button>
                </div>
                <button className="btn primary sm block" disabled={!tDraft.text.trim()} onClick={placeText}>{tEdit >= 0 ? "Done" : "Add text"}</button>
              </>
            )}
            {panel === "bg" && (
              <>
                <div className="share-drawer-h">Background</div>
                <button className="share-opt share-cam" onClick={() => camRef.current?.click()}><span className="share-swatch"><Icon n="camera" s={18} /></span>Take photo</button>
                {BGS.map(([k, l]) => (
                  <button key={k} className={"share-opt" + (cfg.bg === k ? " on" : "")} onClick={() => setBg(k)}>
                    <span className={"share-swatch sw-" + k} style={k === "photo" && photo ? { backgroundImage: `url(${photo.src})` } : null}>{k === "photo" && !photo && <Icon n="plus" s={16} />}</span>{l}
                  </button>
                ))}
                {photo && <button className="btn ghost sm block" onClick={() => fileRef.current?.click()}>Choose another</button>}
              </>
            )}
            {panel === "preset" && (
              <>
                <div className="share-drawer-h">Preset</div>
                {TEMPLATES.map(([k, l]) => (
                  <button key={k} className={"share-preset" + (cfg.tpl === k ? " on" : "")} onClick={() => setCfg((c) => ({ ...c, tpl: k }))}>
                    <TemplateThumb tpl={k} cfg={cfg} d={d} photo={photo} W={W} H={H} ready={fontsReady + tick} />
                    <span>{l}</span>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>

        <div className="share-rail">
          {[["preset", "Preset", "layout"], ["stickers", "Stickers", "sticker"], ["text", "Text", "type"], ["bg", "Background", "image"]].map(([k, l, ic]) => (
            <button key={k} className={"share-rail-btn" + (panel === k ? " on" : "")} onClick={() => toggle(k)} aria-expanded={panel === k}>
              <span className="share-rail-ic"><Icon n={ic} s={22} /></span>{l}
            </button>
          ))}
        </div>
      </div>

      {selDef && <div className="share-tools show">
        {selDef?.id === "text" && <button className="btn ghost sm" onClick={editText}><Icon n="edit" s={15} /> Edit</button>}
        <button className="btn ghost sm" onClick={() => mod((s) => ({ ...s, s: Math.max(0.25, s.s / 1.2) }))} aria-label="Smaller">−</button>
        <button className="btn ghost sm" onClick={() => mod((s) => ({ ...s, s: Math.min(4, s.s * 1.2) }))} aria-label="Bigger">+</button>
        <button className="btn ghost sm" onClick={() => mod((s) => ({ ...s, r: s.r + Math.PI / 12 }))}>Rotate</button>
        <button className="btn ghost sm" onClick={remove}><Icon n="trash" s={15} /> Remove</button>
        <button className="btn subtle sm" onClick={() => setSel(-1)}>Done</button>
      </div>}
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickPhoto} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={pickPhoto} />
      {postOpen && <PostSheet image={postOpen} ratio={W / H} acct={acct} me={me} state={state} w={w} toast={toast} onClose={() => setPostOpen(null)}
        onPosted={(pid) => { setPostOpen(null); onPosted?.(w.id, pid); }} />}
    </div>
  );
}

function TemplateThumb({ tpl, cfg, d, photo, W, H, ready }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current, k = 0.2; c.width = Math.round(W * k); c.height = Math.round(H * k);
    const ctx = c.getContext("2d"); ctx.save(); ctx.scale(k, k); render(ctx, W, H, { ...cfg, tpl, stickers: [] }, d, photo, -1); ctx.restore();
  }, [tpl, cfg.bg, d, photo, W, H, ready]);
  return <canvas ref={ref} className={"share-preset-c" + (cfg.bg === "clear" ? " clear" : "")} style={{ aspectRatio: `${W} / ${H}` }} aria-hidden="true" />;
}

// ------------------------------------------------------------------ posting
function PostSheet({ image, ratio, acct, me, state, w, toast, onClose, onPosted }) {
  const [caption, setCaption] = useState(""), [song, setSong] = useState(null), [busy, setBusy] = useState(false);
  const post = async () => {
    if (busy) return; setBusy(true);
    try {
      const pid = await acct.api.createPost(me, postSummary(state, w), caption.trim(), { image, ratio, song });
      onPosted(pid);
    } catch (e) { toast?.({ text: e.message }); setBusy(false); }
  };
  return (
    <Sheet title="New post" onClose={onClose} action={{ label: busy ? "Posting…" : "Post", onClick: post, disabled: busy }}>
      <div className="post-top">
        <img src={image} alt="Your workout image" className="post-thumb" style={{ aspectRatio: ratio }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <label className="eyebrow" htmlFor="post-cap">Caption</label>
          <textarea id="post-cap" className="input" rows={4} maxLength={280} placeholder="Write a caption…" value={caption} onChange={(e) => setCaption(e.target.value)} />
          <div className="tiny muted" style={{ textAlign: "right", marginTop: 4 }}>{caption.length}/280</div>
        </div>
      </div>
      <div className="eyebrow" style={{ margin: "14px 0 8px" }}>Song</div>
      <SongPicker song={song} onChange={setSong} />
      <div className="tiny muted" style={{ marginTop: 12 }}>Only your accepted friends can see this post.</div>
    </Sheet>
  );
}

// one shared player so only one preview plays at a time
const player = (() => { let a = null, cur = null, subs = new Set(); const emit = () => subs.forEach((f) => f(cur));
  return {
    toggle(url) { if (!a) { a = new Audio(); a.onended = () => { cur = null; emit(); }; } if (cur === url) { a.pause(); cur = null; } else { a.src = url; a.play().catch(() => {}); cur = url; } emit(); },
    stop() { if (a) a.pause(); cur = null; emit(); },
    use() { const [c, set] = useState(cur); useEffect(() => { subs.add(set); return () => subs.delete(set); }, []); return c; },
  }; })();
export const songPlayer = player;

// Music catalogues don't allow reading results across websites with fetch, so load them as scripts (JSONP).
let jsonpN = 0;
function jsonp(url) {
  return new Promise((resolve, reject) => {
    const cb = `__fdSongs${++jsonpN}`, s = document.createElement("script");
    const done = () => { clearTimeout(t); delete window[cb]; s.remove(); };
    const t = setTimeout(() => { done(); reject(new Error("timed out")); }, 8000);
    window[cb] = (j) => { done(); resolve(j); };
    s.onerror = () => { done(); reject(new Error("blocked")); };
    s.src = url + (url.includes("?") ? "&" : "?") + "callback=" + cb;
    document.head.appendChild(s);
  });
}
// Apple Music first, Deezer if Apple can't be reached. Both give 30-second previews.
async function searchSongs(term) {
  const errs = [];
  try {
    const j = await jsonp(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=12&country=${region()}`);
    return { src: "Apple Music", list: (j.results || []).filter((x) => x.previewUrl).map((x) => ({ title: x.trackName, artist: x.artistName, art: (x.artworkUrl100 || "").replace("100x100", "200x200"), preview: x.previewUrl, url: x.trackViewUrl })) };
  } catch (e) { errs.push("Apple " + e.message); }
  try {
    const j = await jsonp(`https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=12&output=jsonp`);
    if (j.error) throw new Error(j.error.message || "error");
    return { src: "Deezer", list: (j.data || []).filter((x) => x.preview).map((x) => ({ title: x.title, artist: x.artist?.name || "", art: x.album?.cover_medium || "", preview: x.preview, url: x.link })) };
  } catch (e) { errs.push("Deezer " + e.message); }
  throw new Error(errs.join(", "));
}
const region = () => { const m = (navigator.language || "").match(/-([A-Z]{2})$/i); return m ? m[1].toUpperCase() : "US"; };
export function SongPicker({ song, onChange }) {
  const [q, setQ] = useState(""), [res, setRes] = useState([]), [state, setState] = useState("idle"), [why, setWhy] = useState(""), [src, setSrc] = useState("");
  const playing = player.use();
  useEffect(() => () => player.stop(), []);
  useEffect(() => {
    const t = q.trim(); if (t.length < 2) { setRes([]); setState("idle"); return; }
    setState("loading");
    let gone = false;
    const h = setTimeout(async () => {
      try { const r = await searchSongs(t); if (!gone) { setRes(r.list); setSrc(r.src); setState("done"); } }
      catch (e) { if (!gone) { setWhy(e.message); setState("error"); } }
    }, 350);
    return () => { gone = true; clearTimeout(h); };
  }, [q]);
  if (song) return (
    <div className="song-row on">
      <img src={song.art} alt="" />
      <div className="song-t"><b>{song.title}</b><span>{song.artist}</span></div>
      <button className="song-play" onClick={() => player.toggle(song.preview)} aria-label={playing === song.preview ? "Pause preview" : "Play preview"}><Icon n={playing === song.preview ? "pause" : "play"} s={16} /></button>
      <button className="btn subtle sm" onClick={() => { player.stop(); onChange(null); }} aria-label="Remove song"><Icon n="x" s={16} /></button>
    </div>
  );
  return (
    <div>
      <input className="input" type="search" placeholder="Search for a song or artist" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
      {state === "loading" && <div className="fr-loading" style={{ padding: "14px 0" }}><div className="spinner" /></div>}
      {state === "error" && <div className="small bad" style={{ marginTop: 8 }}>Couldn't search songs.<div className="tiny muted" style={{ marginTop: 2 }}>Details: {why}</div></div>}
      {state === "done" && !res.length && <div className="small muted" style={{ marginTop: 8 }}>No songs found.</div>}
      <div className="song-list">
        {res.map((x) => (
          <div key={x.preview} className="song-row">
            <img src={x.art} alt="" />
            <button className="song-t" onClick={() => { player.stop(); onChange(x); }}><b>{x.title}</b><span>{x.artist}</span></button>
            <button className="song-play" onClick={() => player.toggle(x.preview)} aria-label={playing === x.preview ? "Pause preview" : "Play preview"}><Icon n={playing === x.preview ? "pause" : "play"} s={16} /></button>
          </div>
        ))}
      </div>
      {res.length > 0 && <div className="tiny muted" style={{ marginTop: 6 }}>Song previews from {src}. Tap a song to add it.</div>}
    </div>
  );
}
