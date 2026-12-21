// Fodder engine: pure logic. No React here.
// All loads stored in kg, heights in cm, distances in km, durations in minutes.

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const pad = (n) => String(n).padStart(2, "0");
export const dayKey = (d = new Date()) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
export const parseDay = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const daysBetween = (a, b) => Math.round((parseDay(dayKey(b)) - parseDay(dayKey(a))) / 864e5);
export const weekStart = (d = new Date()) => { const x = parseDay(dayKey(d)); const wd = (x.getDay() + 6) % 7; return addDays(x, -wd); };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const round = (v, s = 1) => Math.round(v / s) * s;
const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

export function interp(x, xs, ys) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]) return ys[i - 1] + ((x - xs[i - 1]) / (xs[i] - xs[i - 1])) * (ys[i] - ys[i - 1]);
  }
  return ys[ys.length - 1];
}

export const KG_PER_LB = 0.45359237;
export const toDisp = (kg, units) => (kg == null || kg === "" ? "" : units === "lb" ? round(kg / KG_PER_LB, 0.5) : round(kg, 0.25));
export const fromDisp = (v, units) => { const n = parseFloat(v); if (!isFinite(n)) return null; return units === "lb" ? n * KG_PER_LB : n; };
export const e1rm = (w, r) => (r <= 0 ? 0 : r === 1 ? w : w * (1 + Math.min(r, 15) / 30));
// ---- unit preferences. Data is always stored metric; these only change what's shown and typed.
export const KM_PER_MI = 1.609344, ML_PER_FLOZ = 29.5735, CM_PER_IN = 2.54;
export const UNIT_OPTS = {
  w: [["kg", "kg"], ["lb", "lb"]],
  h: [["cm", "cm"], ["ftin", "ft / in"]],
  len: [["cm", "cm"], ["in", "in"]],
  dist: [["km", "km"], ["mi", "miles"]],
  vol: [["ml", "ml / L"], ["floz", "fl oz"]],
};
export const METRIC = { units: "kg", heightUnit: "cm", lenUnit: "cm", distUnit: "km", volUnit: "ml" };
export const IMPERIAL = { units: "lb", heightUnit: "ftin", lenUnit: "in", distUnit: "mi", volUnit: "floz" };
// Accepts a profile or a bare weight unit string ("kg" | "lb").
export function unitPrefs(p) {
  if (typeof p === "string" || p == null) p = { units: p || "kg" };
  if (p.w && p.dist) return p; // already prefs
  const imp = p.units === "lb";
  return { w: p.units || "kg", h: p.heightUnit || (imp ? "ftin" : "cm"), len: p.lenUnit || (imp ? "in" : "cm"), dist: p.distUnit || (imp ? "mi" : "km"), vol: p.volUnit || (imp ? "floz" : "ml") };
}
export const distOut = (km, U) => (km == null ? "" : U.dist === "mi" ? round(km / KM_PER_MI, 0.01) : round(km, 0.01));
export const distIn = (v, U) => { const n = parseFloat(v); if (!isFinite(n)) return null; return U.dist === "mi" ? n * KM_PER_MI : n; };
export const speedText = (km, min, U) => `${((U.dist === "mi" ? km / KM_PER_MI : km) / (min / 60)).toFixed(1)} ${U.dist === "mi" ? "mph" : "km/h"}`;
export const lenOut = (cm, U) => (cm == null ? "" : U.len === "in" ? round(cm / CM_PER_IN, 0.1) : round(cm, 0.1));
export const lenIn = (v, U) => { const n = parseFloat(v); if (!isFinite(n)) return null; return U.len === "in" ? n * CM_PER_IN : n; };
export function heightText(cm, U) {
  if (!cm) return "";
  if (U.h !== "ftin") return `${Math.round(cm)} cm`;
  let tin = Math.round(cm / CM_PER_IN); return `${Math.floor(tin / 12)}′${tin % 12}″`;
}
export function waterText(ml, U, digits = 2) {
  if (U.vol === "floz") return `${Math.round(ml / ML_PER_FLOZ)} fl oz`;
  return `${(ml / 1000).toFixed(digits)} L`;
}
export const waterStep = (U) => (U.vol === "floz" ? 8 * ML_PER_FLOZ : 250); // one glass
export const waterIn = (v, U) => { const n = parseFloat(v); if (!isFinite(n)) return null; return U.vol === "floz" ? n * ML_PER_FLOZ : n; };
export const waterOut = (ml, U) => (ml == null || ml === "" ? "" : U.vol === "floz" ? Math.round(ml / ML_PER_FLOZ) : Math.round(ml));
// convert "NN kg", "NN km" and "NN km/h" mentions inside engine-generated text to the user's units
export const unitText = (text, units) => {
  const U = unitPrefs(units);
  let t = String(text);
  if (U.w === "lb") t = t.replace(/(\d+(?:\.\d+)?) kg(?!\/)/g, (m, n) => `${toDisp(+n, "lb")} lb`);
  if (U.dist === "mi") t = t.replace(/(\d+(?:\.\d+)?) km\/h/g, (m, n) => `${(+n / KM_PER_MI).toFixed(1)} mph`).replace(/(\d+(?:\.\d+)?) km\b/g, (m, n) => `${round(+n / KM_PER_MI, 0.1)} mi`);
  return t;
};

// ---------------------------------------------------------------- goals
export const GOALS = {
  muscle: { label: "Build muscle", pos: "HYP", weights: { STR: 0.3, PRO: 0.2, CON: 0.2, NUT: 0.15, REC: 0.1, END: 0.05 } },
  strength: { label: "Build strength", pos: "PWR", weights: { STR: 0.4, PRO: 0.2, CON: 0.15, REC: 0.12, NUT: 0.08, END: 0.05 } },
  fatloss: { label: "Lose body fat", pos: "CUT", weights: { CON: 0.25, NUT: 0.25, END: 0.2, PRO: 0.15, REC: 0.1, STR: 0.05 } },
  endurance: { label: "Improve endurance", pos: "ENG", weights: { END: 0.35, CON: 0.2, PRO: 0.15, REC: 0.15, NUT: 0.1, STR: 0.05 } },
  general: { label: "General fitness", pos: "ATH", weights: { STR: 0.18, END: 0.18, CON: 0.18, PRO: 0.16, REC: 0.15, NUT: 0.15 } },
};
export const ATTRS = [
  { k: "STR", ab: "STR", name: "Strength" }, { k: "END", ab: "EDR", name: "Endurance" }, { k: "CON", ab: "CON", name: "Consistency" },
  { k: "PRO", ab: "PRG", name: "Progress" }, { k: "REC", ab: "REC", name: "Recovery" }, { k: "NUT", ab: "NTR", name: "Nutrition" },
];
export const AB = { STR: "STR", END: "EDR", CON: "CON", PRO: "PRG", REC: "REC", NUT: "NTR" };
export const TIERS = [
  { k: "bronze", name: "Bronze", min: 0 }, { k: "silver", name: "Silver", min: 60 }, { k: "gold", name: "Gold", min: 70 },
  { k: "elite", name: "Elite", min: 80 }, { k: "icon", name: "Icon", min: 90 },
];
export const tierOf = (ovr) => [...TIERS].reverse().find((t) => ovr >= t.min);
export const nextTier = (ovr) => TIERS.find((t) => t.min > ovr) || null;

// ---------------------------------------------------------------- exercise library
const L = (id, n, m, slot, eq, c, cue, extra = {}) => ({ id, n, m, slot, eq, c, cue, ...extra });
export const LIB = [
  L("bb_bench", "Barbell Bench Press", "chest", "hpress", ["barbell", "bench"], 1, "Shoulder blades pinned back, feet planted. Lower the bar to mid-chest under control, then press up and slightly back.", { lift: "bench", f: 1 }),
  L("db_bench", "Dumbbell Bench Press", "chest", "hpress", ["dumbbell", "bench"], 1, "Log the weight of one dumbbell. Lower until the dumbbells sit just outside the chest, elbows about 45° from the torso, then press.", { lift: "bench", f: 2.2, db: 1 }),
  L("m_chest", "Machine Chest Press", "chest", "hpress", ["machine"], 1, "Set the handles at mid-chest height. Press without locking out hard; control the return for 2 seconds.", { lift: "bench", f: 0.8, mach: 1 }),
  L("pushup", "Push-Up", "chest", "hpress", ["bodyweight"], 1, "Body in one straight line from head to heels. Chest touches the floor, elbows about 45°. Log reps; leave weight at 0.", { bw: "pushup" }),
  L("dip", "Dip", "chest", "hpress", ["dipbar"], 1, "Lean slightly forward, lower until shoulders are just below elbows, then drive up. Stop short of any shoulder discomfort.", { bwAdd: 1 }),
  L("bb_ohp", "Overhead Press", "shoulders", "vpress", ["barbell"], 1, "Squeeze glutes and brace. Press the bar in a straight line, moving your head back then through once it passes your face.", { lift: "ohp", f: 1 }),
  L("db_ohp", "Seated Dumbbell Shoulder Press", "shoulders", "vpress", ["dumbbell", "bench"], 1, "Log the weight of one dumbbell. Back against the pad, press up and slightly in; lower to ear level.", { lift: "ohp", f: 2.2, db: 1 }),
  L("m_ohp", "Machine Shoulder Press", "shoulders", "vpress", ["machine"], 1, "Seat height so handles start at shoulder level. Press smoothly, keep ribs down.", { lift: "ohp", f: 0.8, mach: 1 }),
  L("kb_press", "Kettlebell Press", "shoulders", "vpress", ["kettlebell"], 1, "Rack the bell on the forearm, brace, press overhead with the bicep finishing by the ear.", { db: 1 }),
  L("pike_pu", "Pike Push-Up", "shoulders", "vpress", ["bodyweight"], 1, "Hips high in an inverted V. Lower the top of your head toward the floor between your hands, then press back up."),
  L("db_incline", "Incline Dumbbell Press", "chest", "incline", ["dumbbell", "bench"], 1, "Bench at 30°. Log one dumbbell. Lower to upper chest with control and press up.", { db: 1 }),
  L("bb_incline", "Incline Barbell Bench Press", "chest", "incline", ["barbell", "bench"], 1, "Bench at 30°. Touch the bar to the upper chest, press back over the shoulders."),
  L("fe_pushup", "Feet-Elevated Push-Up", "chest", "incline", ["bodyweight"], 1, "Feet on a box or bench. Keep a rigid plank and lower the chest to the floor."),
  L("cable_fly", "Cable Fly", "chest", "fly", ["cable"], 0, "Slight bend in the elbows, bring the handles together in a hugging arc. Feel the stretch, don't chase weight."),
  L("pec_deck", "Pec Deck", "chest", "fly", ["machine"], 0, "Handles at chest height, squeeze together and pause 1 second, return slowly."),
  L("db_fly", "Dumbbell Fly", "chest", "fly", ["dumbbell", "bench"], 0, "Lower in a wide arc until you feel a stretch across the chest; keep elbows softly bent.", { db: 1 }),
  L("band_fly", "Band Chest Fly", "chest", "fly", ["bands"], 0, "Anchor the band behind you, bring hands together in front of the chest with soft elbows."),
  L("db_lat", "Dumbbell Lateral Raise", "shoulders", "lateral", ["dumbbell"], 0, "Raise out to the sides to shoulder height, leading with the elbows. Light weight, strict form.", { db: 1 }),
  L("cable_lat", "Cable Lateral Raise", "shoulders", "lateral", ["cable"], 0, "Cable from the low pulley across the body. Raise to shoulder height, lower slowly."),
  L("band_lat", "Band Lateral Raise", "shoulders", "lateral", ["bands"], 0, "Stand on the band, raise to shoulder height with a slight elbow bend."),
  L("face_pull", "Face Pull", "shoulders", "reardelt", ["cable"], 0, "Rope at upper-chest height. Pull toward the eyes, elbows high, rotating the hands back."),
  L("rev_deck", "Reverse Pec Deck", "shoulders", "reardelt", ["machine"], 0, "Chest on the pad, sweep arms back in a wide arc, pause, return slowly."),
  L("band_pa", "Band Pull-Apart", "shoulders", "reardelt", ["bands"], 0, "Arms straight at shoulder height, pull the band apart to the chest, squeezing the shoulder blades."),
  L("db_rdf", "Rear Delt Dumbbell Fly", "shoulders", "reardelt", ["dumbbell"], 0, "Hinge forward with a flat back, raise the dumbbells out wide with soft elbows.", { db: 1 }),
  L("pushdown", "Cable Triceps Pushdown", "triceps", "triceps", ["cable"], 0, "Elbows pinned at your sides, extend fully and squeeze, return to about 90°."),
  L("oh_ext", "Overhead Dumbbell Triceps Extension", "triceps", "triceps", ["dumbbell"], 0, "Hold one dumbbell overhead with both hands, lower behind the head, extend without flaring the elbows."),
  L("skull", "Skull Crusher", "triceps", "triceps", ["barbell", "bench"], 0, "Lower the bar toward the forehead by bending only the elbows, then extend."),
  L("cg_pushup", "Close-Grip Push-Up", "triceps", "triceps", ["bodyweight"], 0, "Hands under the shoulders, elbows tucked to the ribs, full range."),
  L("band_pd", "Band Pushdown", "triceps", "triceps", ["bands"], 0, "Anchor high, elbows at your sides, extend fully."),
  L("bb_row", "Barbell Row", "back", "hpull", ["barbell"], 1, "Hinge to about 45°, flat back. Row the bar to the lower ribs, control the descent.", { lift: "row", f: 1 }),
  L("db_row", "One-Arm Dumbbell Row", "back", "hpull", ["dumbbell"], 1, "One hand on a bench or thigh, flat back. Pull the dumbbell to the hip, not the chest.", { db: 1 }),
  L("cable_row", "Seated Cable Row", "back", "hpull", ["cable"], 1, "Tall chest, pull the handle to the stomach, squeeze shoulder blades, let them protract on the return.", { lift: "row", f: 0.8, mach: 1 }),
  L("m_row", "Chest-Supported Machine Row", "back", "hpull", ["machine"], 1, "Chest on the pad, drive elbows back, pause 1 second.", { lift: "row", f: 0.75, mach: 1 }),
  L("inv_row", "Inverted Row", "back", "hpull", ["pullupbar"], 1, "Hang under a bar or rings with a straight body, pull the chest to the bar."),
  L("band_row", "Band Row", "back", "hpull", ["bands"], 1, "Anchor at chest height, row to the ribs, squeeze shoulder blades."),
  L("kb_row", "Kettlebell Row", "back", "hpull", ["kettlebell"], 1, "Hinge with a flat back, row the bell to the hip.", { db: 1 }),
  L("pullup", "Pull-Up", "back", "vpull", ["pullupbar"], 1, "Overhand grip, start from a dead hang, pull until the chin clears the bar. Log added weight only (0 = bodyweight).", { bw: "pullup", bwAdd: 1 }),
  L("chinup", "Chin-Up", "back", "vpull", ["pullupbar"], 1, "Underhand shoulder-width grip, full hang to chin over bar. Log added weight only.", { bw: "pullup", bwAdd: 1 }),
  L("pulldown", "Lat Pulldown", "back", "vpull", ["cable"], 1, "Grip just outside shoulders, pull the bar to the upper chest while leaning back slightly.", { lift: "row", f: 0.75, mach: 1 }),
  L("band_pulldown", "Band Lat Pulldown", "back", "vpull", ["bands"], 1, "Anchor high, kneel, pull elbows down to the ribs."),
  L("bb_curl", "Barbell Curl", "biceps", "biceps", ["barbell"], 0, "Elbows still at your sides, curl without swinging, lower over 2 seconds."),
  L("db_curl", "Dumbbell Curl", "biceps", "biceps", ["dumbbell"], 0, "Log one dumbbell. Supinate as you curl, full range.", { db: 1 }),
  L("hammer", "Hammer Curl", "biceps", "biceps", ["dumbbell"], 0, "Neutral grip, curl with elbows fixed.", { db: 1 }),
  L("cable_curl", "Cable Curl", "biceps", "biceps", ["cable"], 0, "Low pulley, elbows pinned, squeeze at the top."),
  L("band_curl", "Band Curl", "biceps", "biceps", ["bands"], 0, "Stand on the band, curl with elbows at your sides."),
  L("squat", "Back Squat", "quads", "squat", ["barbell", "rack"], 1, "Bar on upper back, brace hard, sit down between your hips to at least parallel, knees tracking over toes.", { lift: "squat", f: 1 }),
  L("front_squat", "Front Squat", "quads", "squat", ["barbell", "rack"], 1, "Bar on the front delts, elbows high, upright torso, squat deep.", { lift: "squat", f: 1.18 }),
  L("goblet", "Goblet Squat", "quads", "squat", ["dumbbell"], 1, "Hold one dumbbell at the chest, elbows inside the knees at the bottom, stay tall."),
  L("kb_goblet", "Kettlebell Goblet Squat", "quads", "squat", ["kettlebell"], 1, "Hold the bell by the horns at the chest, squat between the hips."),
  L("leg_press", "Leg Press", "quads", "squat", ["machine"], 1, "Feet shoulder-width mid-platform. Lower until hips start to tuck, press without locking knees.", { lift: "squat", f: 0.45, mach: 1 }),
  L("hack", "Hack Squat", "quads", "squat", ["machine"], 1, "Back flat on the pad, descend deep with control, drive through the whole foot.", { lift: "squat", f: 0.75, mach: 1 }),
  L("bw_squat", "Bodyweight Squat", "quads", "squat", ["bodyweight"], 1, "Arms forward for balance, sit deep, stand tall. Slow the lowering phase to 3 seconds to make it harder."),
  L("deadlift", "Deadlift", "hamstrings", "hinge", ["barbell"], 1, "Bar over mid-foot, flat back, push the floor away and stand tall. Reset each rep.", { lift: "deadlift", f: 1 }),
  L("rdl", "Romanian Deadlift", "hamstrings", "hinge", ["barbell"], 1, "Soft knees, push hips back until you feel a deep hamstring stretch, bar close to the legs."),
  L("db_rdl", "Dumbbell Romanian Deadlift", "hamstrings", "hinge", ["dumbbell"], 1, "Log one dumbbell. Hips back, flat back, dumbbells slide down the thighs.", { db: 1 }),
  L("kb_swing", "Kettlebell Swing", "glutes", "hinge", ["kettlebell"], 1, "Hike the bell back, snap the hips forward to float it to chest height. Power from hips, not arms."),
  L("sl_rdl", "Single-Leg RDL", "hamstrings", "hinge", ["bodyweight"], 1, "Balance on one leg, hinge forward with the free leg extending back, hips square."),
  L("bss", "Bulgarian Split Squat", "quads", "lunge", ["dumbbell", "bench"], 1, "Rear foot on a bench, front foot far enough forward to sink straight down. Log one dumbbell.", { db: 1 }),
  L("walk_lunge", "Walking Lunge", "quads", "lunge", ["dumbbell"], 1, "Long steps, back knee almost touches the floor, push through the front heel. Log one dumbbell.", { db: 1 }),
  L("rev_lunge", "Reverse Lunge", "quads", "lunge", ["bodyweight"], 1, "Step back, lower the back knee toward the floor, drive up through the front foot."),
  L("step_up", "Step-Up", "glutes", "lunge", ["dumbbell", "bench"], 1, "Whole foot on the box, drive through that heel; don't push off the back foot.", { db: 1 }),
  L("leg_ext", "Leg Extension", "quads", "legext", ["machine"], 0, "Pad on the lower shin, extend fully and pause, lower slowly."),
  L("lying_curl", "Lying Leg Curl", "hamstrings", "legcurl", ["machine"], 0, "Hips pressed into the pad, curl heels to glutes, lower over 3 seconds."),
  L("seated_curl", "Seated Leg Curl", "hamstrings", "legcurl", ["machine"], 0, "Thigh pad snug, curl fully, control the return."),
  L("nordic", "Nordic Curl", "hamstrings", "legcurl", ["bodyweight"], 0, "Anchor the heels, lower the body forward as slowly as possible, use hands to catch, pull back."),
  L("band_curl_leg", "Band Leg Curl", "hamstrings", "legcurl", ["bands"], 0, "Lie face down with the band around the ankles, curl heels toward glutes."),
  L("hip_thrust", "Barbell Hip Thrust", "glutes", "glute", ["barbell", "bench"], 1, "Upper back on the bench, chin tucked, drive hips up until thighs are level, pause."),
  L("db_thrust", "Dumbbell Hip Thrust", "glutes", "glute", ["dumbbell", "bench"], 1, "Dumbbell across the hips, upper back on the bench, drive up and squeeze."),
  L("glute_bridge", "Glute Bridge", "glutes", "glute", ["bodyweight"], 0, "Lie on your back, heels close to glutes, drive hips up and squeeze for 2 seconds."),
  L("pull_through", "Cable Pull-Through", "glutes", "glute", ["cable"], 0, "Facing away from a low pulley, hinge back then snap hips forward."),
  L("calf_machine", "Standing Calf Raise", "calves", "calf", ["machine"], 0, "Full stretch at the bottom, rise high, pause 1 second at the top."),
  L("db_calf", "Dumbbell Calf Raise", "calves", "calf", ["dumbbell"], 0, "Ball of the foot on a step, full range, pause at the top.", { db: 1 }),
  L("bw_calf", "Bodyweight Calf Raise", "calves", "calf", ["bodyweight"], 0, "Single-leg on a step for more challenge, full stretch, slow lowering."),
  L("hkr", "Hanging Knee Raise", "core", "core", ["pullupbar"], 0, "Hang still, curl knees toward the chest by tilting the pelvis, no swinging."),
  L("cable_crunch", "Cable Crunch", "core", "core", ["cable"], 0, "Kneel facing the stack, rope by the head, crunch the ribs toward the hips."),
  L("dead_bug", "Dead Bug", "core", "core", ["bodyweight"], 0, "Low back pressed to the floor, extend opposite arm and leg slowly, alternate."),
  L("pallof", "Pallof Press", "core", "core", ["bands"], 0, "Band anchored to your side, press straight out and resist rotation for 2 seconds."),
  L("ab_wheel", "Ab Wheel Rollout", "core", "core", ["abwheel"], 0, "From the knees, roll out with a braced, flat back, only as far as you can return."),
  // machine & cable options found in public gyms
  L("smith_bench", "Smith Machine Bench Press", "chest", "hpress", ["machine", "bench"], 1, "Bench set so the bar touches mid-chest. Unrack, lower under control, press to just short of lockout.", { lift: "bench", f: 0.9, mach: 1 }),
  L("m_incline", "Incline Machine Press", "chest", "incline", ["machine"], 1, "Seat so handles line up with the upper chest. Press up and in, return slowly for a deep stretch."),
  L("cable_chest_press", "Cable Chest Press", "chest", "hpress", ["cable"], 1, "Handles at chest height, staggered stance. Press forward and together, control the return.", { lift: "bench", f: 0.75, mach: 1 }),
  L("m_lat_raise", "Machine Lateral Raise", "shoulders", "lateral", ["machine"], 0, "Pads on the outside of the arms, raise to shoulder height, pause, lower slowly."),
  L("assist_pullup", "Assisted Pull-Up Machine", "back", "vpull", ["machine"], 1, "Kneel on the pad, full hang to chin over the bar. Log the counterweight in workout notes and track reps; use less assistance over time."),
  L("cg_pulldown", "Close-Grip Lat Pulldown", "back", "vpull", ["cable"], 1, "V-handle, lean back slightly, pull to the upper chest driving elbows down to the ribs."),
  L("sa_pulldown", "Straight-Arm Cable Pulldown", "back", "vpull", ["cable"], 0, "Arms nearly straight, sweep the bar from eye level down to the thighs using the lats."),
  L("tbar", "T-Bar Row", "back", "hpull", ["machine"], 1, "Chest on the pad if available, row to the lower chest, squeeze, lower with control.", { lift: "row", f: 0.85, mach: 1 }),
  L("m_pulldown", "Machine Lat Pulldown", "back", "vpull", ["machine"], 1, "Thighs locked under the pad, pull the handles down to shoulder level, control the return.", { lift: "row", f: 0.7, mach: 1 }),
  L("preacher", "Machine Preacher Curl", "biceps", "biceps", ["machine"], 0, "Armpits snug to the pad, curl fully, lower all the way without bouncing."),
  L("rope_hammer", "Cable Rope Hammer Curl", "biceps", "biceps", ["cable"], 0, "Rope on the low pulley, neutral grip, elbows pinned, curl and squeeze."),
  L("m_tri", "Machine Triceps Extension", "triceps", "triceps", ["machine"], 0, "Elbows on the pad, extend fully, return to about 90°."),
  L("cable_oh_tri", "Cable Overhead Triceps Extension", "triceps", "triceps", ["cable"], 0, "Face away from the stack, rope behind the head, extend overhead keeping elbows narrow."),
  L("assist_dip", "Assisted Dip Machine", "triceps", "triceps", ["machine"], 1, "Upright torso, lower until upper arms are about parallel, press back up. Stop short of shoulder discomfort."),
  L("smith_squat", "Smith Machine Squat", "quads", "squat", ["machine"], 1, "Feet slightly forward of the bar, sit down to at least parallel, drive up through the whole foot.", { lift: "squat", f: 0.85, mach: 1 }),
  L("sl_leg_press", "Single-Leg Press", "quads", "lunge", ["machine"], 1, "One foot mid-platform, lower until the hip starts to tuck, press without locking the knee."),
  L("back_ext", "Back Extension", "hamstrings", "hinge", ["machine"], 1, "Hips on the pad, hinge down with a flat back, rise until the body is straight; don't hyperextend."),
  L("abductor", "Hip Abduction Machine", "glutes", "glute", ["machine"], 0, "Lean slightly forward, push the pads out, pause, return slowly."),
  L("kickback", "Cable Glute Kickback", "glutes", "glute", ["cable"], 0, "Ankle strap on the low pulley, kick back and slightly out with a braced core, squeeze at the top."),
  L("seated_calf", "Seated Calf Raise", "calves", "calf", ["machine"], 0, "Pad on the lower thighs, deep stretch at the bottom, pause at the top."),
  L("m_crunch", "Machine Crunch", "core", "core", ["machine"], 0, "Curl the ribs toward the hips, exhale hard, return slowly."),
  L("woodchop", "Cable Woodchop", "core", "core", ["cable"], 0, "Rotate from high to low across the body with straight arms, hips and core doing the work."),
];
export const LIB_BY_ID = Object.fromEntries(LIB.map((e) => [e.id, e]));
export const libByName = (name) => LIB.find((e) => e.n.toLowerCase() === String(name || "").toLowerCase());

export const EQUIPMENT = [
  { k: "barbell", n: "Barbell & plates" }, { k: "rack", n: "Squat rack" }, { k: "bench", n: "Bench" },
  { k: "dumbbell", n: "Dumbbells" }, { k: "machine", n: "Machines" }, { k: "cable", n: "Cable station" },
  { k: "pullupbar", n: "Pull-up bar" }, { k: "dipbar", n: "Dip bars" }, { k: "kettlebell", n: "Kettlebells" },
  { k: "bands", n: "Resistance bands" }, { k: "abwheel", n: "Ab wheel" },
];
export const STYLES = [["balanced", "Balanced"], ["machines", "Machines & cables"], ["free", "Free weights"]];
export const EQUIP_PRESETS = {
  gym: ["barbell", "rack", "bench", "dumbbell", "machine", "cable", "pullupbar", "dipbar", "kettlebell", "bands", "abwheel"],
  home: ["dumbbell", "bench", "pullupbar", "bands"],
  bodyweight: [],
};
export const hasEq = (ex, eq) => ex.eq.every((q) => q === "bodyweight" || eq.includes(q));

export const MUSCLES = ["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "glutes", "calves", "core"];
const MUSCLE_SLOTS = {
  chest: ["hpress", "incline", "fly"], back: ["vpull", "hpull"], shoulders: ["vpress", "lateral", "reardelt"],
  biceps: ["biceps"], triceps: ["triceps"], quads: ["squat", "lunge", "legext"], hamstrings: ["hinge", "legcurl"],
  glutes: ["glute", "lunge"], calves: ["calf"], core: ["core"],
};

export const SPLITS = {
  ppl: { name: "Push / Pull / Legs", days: [
    { name: "Push", focus: "Chest · Shoulders · Triceps", slots: ["hpress", "vpress", "incline", "lateral", "triceps", "fly", "triceps"] },
    { name: "Pull", focus: "Back · Rear delts · Biceps", slots: ["vpull", "hpull", "hpull", "reardelt", "biceps", "biceps", "core"] },
    { name: "Legs", focus: "Quads · Hamstrings · Glutes", slots: ["squat", "hinge", "lunge", "legcurl", "calf", "legext", "core"] },
  ] },
  ul: { name: "Upper / Lower", days: [
    { name: "Upper", focus: "Chest · Back · Shoulders · Arms", slots: ["hpress", "hpull", "vpress", "vpull", "lateral", "biceps", "triceps", "reardelt"] },
    { name: "Lower", focus: "Quads · Hamstrings · Glutes · Core", slots: ["squat", "hinge", "lunge", "legcurl", "calf", "core", "glute"] },
  ] },
  full: { name: "Full Body", days: [
    { name: "Full Body", focus: "Total body", slots: ["squat", "hpress", "hpull", "hinge", "vpress", "vpull", "core", "lateral"] },
  ] },
  bro: { name: "Bro Split", days: [
    { name: "Chest", focus: "Chest", slots: ["hpress", "incline", "fly", "hpress", "fly"] },
    { name: "Back", focus: "Back", slots: ["vpull", "hpull", "hinge", "hpull", "vpull", "reardelt"] },
    { name: "Legs", focus: "Legs", slots: ["squat", "hinge", "lunge", "legcurl", "legext", "calf"] },
    { name: "Shoulders", focus: "Shoulders", slots: ["vpress", "lateral", "reardelt", "lateral", "vpress", "core"] },
    { name: "Arms", focus: "Biceps · Triceps", slots: ["biceps", "triceps", "biceps", "triceps", "biceps", "triceps"] },
  ] },
  custom: { name: "Custom Split", days: [] },
};

export function prescribe(goal, ex, intensity = "moderate", experience = "beginner") {
  const c = !!ex.c;
  let sets, lo, hi, rest;
  switch (goal) {
    case "strength": [sets, lo, hi, rest] = c ? [4, 3, 6, 180] : [3, 8, 12, 90]; break;
    case "muscle": [sets, lo, hi, rest] = c ? [3, 6, 10, 120] : [3, 10, 15, 75]; break;
    case "endurance": [sets, lo, hi, rest] = c ? [3, 12, 15, 60] : [2, 15, 20, 45]; break;
    case "fatloss": [sets, lo, hi, rest] = c ? [3, 8, 12, 90] : [3, 12, 15, 60]; break;
    default: [sets, lo, hi, rest] = c ? [3, 8, 12, 90] : [3, 10, 15, 60];
  }
  if (ex.slot === "core") { lo = Math.max(lo, 10); hi = Math.max(hi, 15); }
  if (intensity === "low") sets = Math.max(2, sets - 1);
  if (intensity === "high" && c && experience !== "beginner") sets += 1;
  const rir = intensity === "low" ? "3" : intensity === "high" ? "0–1" : "1–2";
  return { sets, repLow: lo, repHigh: hi, rest, rir };
}

const matchesAny = (name, text) => {
  const toks = String(text || "").toLowerCase().split(/[,;\n]+/).map((s) => s.trim()).filter((s) => s.length > 2);
  const n = name.toLowerCase();
  return toks.some((t) => n.includes(t) || t.includes(n));
};

export function alternativesFor(exName, equipment, avoid, exclude = []) {
  const ex = libByName(exName);
  if (!ex) return [];
  return LIB.filter((e) => e.slot === ex.slot && e.id !== ex.id && hasEq(e, equipment) && !matchesAny(e.n, avoid) && !exclude.includes(e.n)).map((e) => e.n);
}

function pickExercise(slot, ctx, used, variant) {
  let cands = LIB.filter((e) => e.slot === slot && hasEq(e, ctx.equipment) && !used.has(e.id) && !matchesAny(e.n, ctx.avoid));
  if (!cands.length) return null;
  const score = (e) => {
    let s = 0;
    if (matchesAny(e.n, ctx.preferred)) s += 20;
    const isMach = e.eq.some((q) => q === "machine" || q === "cable");
    const isFree = e.eq.some((q) => ["barbell", "dumbbell", "kettlebell"].includes(q));
    if (ctx.style === "machines" && isMach) s += 7;
    if (ctx.style === "free" && isFree) s += 7;
    const loadable = e.eq.some((q) => ["barbell", "dumbbell", "machine", "cable", "kettlebell"].includes(q));
    if (loadable) s += 4;
    if (ctx.goal === "strength" && e.eq.includes("barbell")) s += 3;
    if (ctx.experience === "beginner" && (e.eq.includes("machine") || e.eq.includes("dumbbell"))) s += 1;
    return s;
  };
  cands = cands.map((e, i) => ({ e, s: score(e) - i * 0.01 })).sort((a, b) => b.s - a.s);
  const top = cands.filter((c) => c.s >= cands[0].s - 2);
  return top[variant % top.length].e;
}

const exMinutes = (p) => (p.sets * (40 + p.rest)) / 60 + 1.5;
export const estMinutes = (exs) => Math.round(8 + exs.reduce((t, e) => t + exMinutes(e), 0));

export function buildDay(dayTpl, ctx, variant) {
  const used = new Set();
  const out = [];
  let minutes = 8;
  for (const slot of dayTpl.slots) {
    const ex = pickExercise(slot, ctx, used, variant);
    if (!ex) continue;
    const p = prescribe(ctx.goal, ex, ctx.intensity, ctx.experience);
    const t = exMinutes(p);
    if (out.length >= 3 && minutes + t > ctx.duration) break;
    used.add(ex.id);
    minutes += t;
    out.push({ id: uid(), name: ex.n, muscle: ex.m, ...p, alts: alternativesFor(ex.n, ctx.equipment, ctx.avoid).slice(0, 3) });
  }
  return { name: dayTpl.name, focus: dayTpl.focus, exercises: out, estMin: Math.round(minutes) };
}

export function generateProgram(profile, opts) {
  const ctx = {
    goal: profile.goal, experience: profile.experience, equipment: opts.equipment, intensity: opts.intensity,
    preferred: opts.preferred, avoid: opts.avoid, duration: opts.duration, style: opts.style || "balanced",
  };
  let tpls;
  if (opts.split === "custom") {
    tpls = (opts.customDays || []).slice(0, opts.days).map((ms, i) => {
      const slots = [];
      const lists = ms.map((m) => [...MUSCLE_SLOTS[m]]);
      let added = true;
      while (added) { added = false; for (const l of lists) if (l.length) { slots.push(l.shift()); added = true; } }
      return { name: `Day ${i + 1}`, focus: ms.map((m) => m[0].toUpperCase() + m.slice(1)).join(" · "), slots };
    });
  } else {
    const base = SPLITS[opts.split].days;
    tpls = Array.from({ length: opts.days }, (_, i) => {
      const t = base[i % base.length];
      const round_ = Math.floor(i / base.length);
      const label = base.length < opts.days ? `${t.name} ${String.fromCharCode(65 + round_)}` : t.name;
      return { ...t, name: label, _variant: round_ };
    });
  }
  const days = tpls.map((t, i) => buildDay(t, ctx, t._variant ?? i));
  return { id: uid(), split: opts.split, splitName: SPLITS[opts.split].name, days, createdAt: Date.now(), source: "rules", intensity: opts.intensity, duration: opts.duration, notes: programNotes(profile, opts) };
}

export function programNotes(profile, opts) {
  const n = [];
  n.push("Each working set is taken to about " + (opts.intensity === "low" ? "3" : opts.intensity === "high" ? "0–1" : "1–2") + " reps short of failure. Warm up with 1–3 lighter ramp-up sets on the first compound lift.");
  n.push("Progressive overload uses double progression: once every set reaches the top of the rep range with good form, the weight goes up. Until then, add reps.");
  if (profile.goal === "endurance") n.push("Add 2–4 cardio sessions each week (mostly easy, conversational pace, plus one harder interval session). Log them with Log cardio.");
  if (profile.goal === "fatloss") n.push("Pair this with 150+ minutes of weekly cardio or daily walking, and a moderate calorie deficit. Keep lifting heavy to retain muscle.");
  if (profile.goal === "general") n.push("Aim for 90–150 minutes of moderate cardio each week alongside these sessions.");
  if (opts.days >= 6) n.push("Six or more days a week demands good sleep and nutrition. Take an extra rest day whenever recovery check-ins drop.");
  return n;
}

// ---------------------------------------------------------------- nutrition targets
export function nutritionTargets(p) {
  if (!p || !p.weightKg || !p.heightCm || !p.age) return null;
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  const sexAdj = p.sex === "male" ? 5 : p.sex === "female" ? -161 : -78;
  const bmr = base + sexAdj;
  const d = p.daysPerWeek || 3;
  const af = d <= 1 ? 1.2 : d <= 3 ? 1.375 : d <= 5 ? 1.55 : 1.725;
  const tdee = bmr * af;
  let kcal = tdee, protPerKg = 1.6, why;
  switch (p.goal) {
    case "muscle": kcal = tdee + Math.min(300, tdee * 0.1); protPerKg = 1.8; why = "A small surplus (about 10%) supports muscle gain while limiting fat gain."; break;
    case "fatloss": kcal = tdee - Math.min(500, tdee * 0.2); protPerKg = 2.0; why = "A moderate deficit (up to 20%, max 500 kcal) with high protein to retain muscle."; break;
    case "strength": kcal = tdee + tdee * 0.05; protPerKg = 1.8; why = "Slight surplus to fuel heavy training and recovery."; break;
    case "endurance": kcal = tdee + tdee * 0.05; protPerKg = 1.5; why = "Maintenance-plus to fuel training volume; carbohydrates prioritised."; break;
    default: kcal = tdee; protPerKg = 1.6; why = "Maintenance calories with protein to support training.";
  }
  const floor = p.sex === "female" ? 1200 : 1500;
  kcal = Math.max(kcal, floor, bmr * 1.05);
  let protBase = p.weightKg;
  if (p.goal === "fatloss" && p.targetWeightKg && p.targetWeightKg < p.weightKg) protBase = Math.max(p.targetWeightKg, p.weightKg * 0.85);
  const protein = protPerKg * protBase;
  const fat = Math.max(0.8 * p.weightKg, (kcal * (p.goal === "endurance" ? 0.25 : 0.28)) / 9);
  const carbs = Math.max(0, (kcal - protein * 4 - fat * 9) / 4);
  const water = Math.round((35 * p.weightKg) / 250) * 250;
  const t = { kcal: Math.round(kcal / 10) * 10, protein: Math.round(protein), carbs: Math.round(carbs), fat: Math.round(fat), water, bmr: Math.round(bmr), tdee: Math.round(tdee), protPerKg, why, sexKnown: !!(p.sex === "male" || p.sex === "female") };
  const o = p.targetOverride;
  if (o) { for (const k of ["kcal", "protein", "carbs", "fat", "water"]) if (o[k]) t[k] = Number(o[k]); t.custom = true; }
  return t;
}

// ---------------------------------------------------------------- derived training data
export const completedSets = (ex) => (ex.skipped ? [] : (ex.sets || []).filter((s) => s.done && s.r > 0));
export function workoutStats(w) {
  let sets = 0, reps = 0, volume = 0;
  for (const ex of w.exercises || []) for (const s of completedSets(ex)) { sets++; reps += s.r; volume += (s.w || 0) * s.r; }
  const dur = w.endedAt && w.startedAt ? Math.max(1, Math.round((w.endedAt - w.startedAt) / 60000)) : 0;
  return { sets, reps, volume: Math.round(volume), duration: dur };
}

export function exerciseHistory(workouts) {
  const map = {};
  const sorted = [...workouts].sort((a, b) => a.startedAt - b.startedAt);
  for (const w of sorted) for (const ex of w.exercises || []) {
    const ss = completedSets(ex);
    if (!ss.length) continue;
    const best = Math.max(...ss.map((s) => e1rm(s.w || 0, s.r)));
    const top = Math.max(...ss.map((s) => s.w || 0));
    const maxReps = Math.max(...ss.map((s) => s.r));
    (map[ex.name] = map[ex.name] || []).push({ t: w.startedAt, wid: w.id, e1rm: best, top, maxReps, sets: ss, pain: !!w.pain, rpe: w.rpe });
  }
  return map;
}

export function computePRs(workouts) {
  const prs = [];
  const best = {};
  const sorted = [...workouts].sort((a, b) => a.startedAt - b.startedAt);
  for (const w of sorted) for (const ex of w.exercises || []) {
    const ss = completedSets(ex);
    if (!ss.length) continue;
    const bw = ss.every((s) => !s.w);
    const val = bw ? Math.max(...ss.map((s) => s.r)) : Math.max(...ss.map((s) => e1rm(s.w, s.r)));
    const prev = best[ex.name];
    if (prev != null && val > prev + 1e-6) {
      const s = bw ? ss.find((x) => x.r === val) : ss.reduce((a, b) => (e1rm(b.w, b.r) > e1rm(a.w, a.r) ? b : a));
      prs.push({ name: ex.name, t: w.startedAt, wid: w.id, kind: bw ? "reps" : "e1rm", value: val, prev, w: s.w || 0, r: s.r });
    }
    best[ex.name] = Math.max(prev ?? -1, val);
  }
  return prs;
}

export function activityDays(state) {
  const s = new Set();
  for (const w of state.workouts) s.add(dayKey(w.startedAt));
  for (const c of state.cardio) s.add(c.date);
  return s;
}
export function streak(state) {
  const s = activityDays(state);
  for (const k of Object.keys(state.checkins || {})) s.add(k);
  let d = new Date();
  if (!s.has(dayKey(d))) d = addDays(d, -1);
  let n = 0;
  while (s.has(dayKey(d))) { n++; d = addDays(d, -1); }
  return n;
}

export const sessionsBetween = (state, from, to) => {
  const g = state.profile?.goal;
  const cw = g === "muscle" || g === "strength" ? 0.5 : 1;
  let n = 0;
  for (const w of state.workouts) if (w.startedAt >= from && w.startedAt < to) n += 1;
  for (const c of state.cardio) { const t = parseDay(c.date).getTime(); if (t >= from && t < to && c.minutes >= 20) n += cw; }
  return n;
};

export function weeklyTargetStreak(state) {
  const plan = state.profile?.daysPerWeek || 3;
  let ws = weekStart();
  let n = 0;
  if (sessionsBetween(state, ws.getTime(), addDays(ws, 7).getTime()) >= plan) n++;
  const startT = state.profile?.createdAt || Date.now();
  for (let i = 1; i < 52; i++) {
    const a = addDays(ws, -7 * i);
    if (addDays(a, 7).getTime() <= startT) break;
    if (sessionsBetween(state, a.getTime(), addDays(a, 7).getTime()) >= plan) n++; else break;
  }
  return n;
}

// ---------------------------------------------------------------- rating engine
const STD = {
  bench: [0.5, 0.75, 1.0, 1.5, 2.0], squat: [0.75, 1.0, 1.4, 1.9, 2.5], deadlift: [1.0, 1.25, 1.65, 2.25, 2.9],
  ohp: [0.35, 0.5, 0.65, 0.9, 1.2], row: [0.45, 0.65, 0.9, 1.2, 1.5],
};
const FEM = { bench: 0.6, squat: 0.72, deadlift: 0.78, ohp: 0.6, row: 0.65 };
const PTS = [40, 55, 68, 80, 92];
const LIFT_NAMES = { bench: "Bench press", squat: "Squat", deadlift: "Deadlift", ohp: "Overhead press", row: "Row / pulldown", pullup: "Pull-ups", pushup: "Push-ups" };
const scoreFromStd = (x, std) => (x < std[0] ? interp(x, [0, std[0]], [15, 40]) : x > std[4] ? Math.min(99, 92 + ((x - std[4]) / std[4]) * 30) : interp(x, std, PTS));
const sexF = (sex, f) => (sex === "female" ? f : sex === "male" ? 1 : (1 + f) / 2);
function liftScore(lift, ratio, sex) { return scoreFromStd(ratio, STD[lift].map((v) => v * sexF(sex, FEM[lift]))); }
const blendTag = (b) => (b >= 0.999 ? "measured" : b > 0 ? "partial" : "estimated");

function attrSTR(state, bwKg) {
  const p = state.profile, sex = p.sex;
  const cutoff = Date.now() - 120 * 864e5;
  const best = {};
  for (const w of state.workouts) {
    if (w.startedAt < cutoff) continue;
    for (const ex of w.exercises || []) {
      const lib = libByName(ex.name);
      if (!lib) continue;
      for (const s of completedSets(ex)) {
        if (lib.lift) {
          const v = e1rm(s.w || 0, s.r) * lib.f;
          if (v > 0 && v > (best[lib.lift]?.v || 0)) best[lib.lift] = { v, src: ex.name, w: s.w, r: s.r, mach: !!lib.mach };
        } else if (lib.bw === "pullup") {
          const v = ((bwKg + (s.w || 0)) * (1 + Math.min(s.r, 25) / 30)) / bwKg;
          if (v > (best.pullup?.v || 0)) best.pullup = { v, src: ex.name, w: s.w, r: s.r };
        } else if (lib.bw === "pushup" && !s.w) {
          if (s.r > (best.pushup?.v || 0)) best.pushup = { v: s.r, src: ex.name, r: s.r };
        }
      }
    }
  }
  const scores = [], lines = [];
  for (const [k, b] of Object.entries(best)) {
    let sc;
    if (k === "pullup") sc = scoreFromStd(b.v, sex === "female" ? [1.03, 1.1, 1.23, 1.37, 1.53] : sex === "male" ? [1.03, 1.17, 1.33, 1.5, 1.73] : [1.03, 1.13, 1.28, 1.43, 1.63]);
    else if (k === "pushup") sc = scoreFromStd(b.v, sex === "female" ? [3, 10, 20, 30, 45] : sex === "male" ? [10, 20, 35, 50, 70] : [6, 15, 27, 40, 57]);
    else sc = liftScore(k, b.v / bwKg, sex);
    scores.push(sc);
    const detail = k === "pushup" ? `${b.r} reps` : k === "pullup" ? `${b.r} reps${b.w ? ` +${round(b.w, 0.5)} kg` : ""}` : `${b.mach ? `${b.src} (machine, converted conservatively) ` : ""}est. 1RM ${Math.round(b.v)} kg = ${(b.v / bwKg).toFixed(2)}× bodyweight`;
    lines.push(`${LIFT_NAMES[k]}: ${detail} → ${Math.round(sc)}`);
  }
  if (scores.length) {
    scores.sort((a, b) => b - a);
    const top = scores.slice(0, 3);
    let v = avg(top);
    if (scores.length === 1) { v = Math.min(v, 75); lines.push("Only one benchmark lift logged, so STR is capped at 75 until more lifts are logged."); }
    return { v, status: "measured", lines: [`Average of your best ${top.length} benchmark lift score${top.length > 1 ? "s" : ""} from the last 120 days, scaled to bodyweight${sex ? "" : " (sex not set: blended standards)"}.`, ...lines] };
  }
  const rep = p.lifts || {};
  const rs = [];
  for (const k of ["bench", "squat", "deadlift"]) {
    const x = rep[k];
    if (x && x.w > 0 && x.r > 0) { const sc = liftScore(k, e1rm(x.w, x.r) / bwKg, sex) * 0.95; rs.push(sc); lines.push(`${LIFT_NAMES[k]} (self-reported ${round(x.w, 0.5)} kg × ${x.r}) → ${Math.round(sc)}`); }
  }
  if (rs.length) return { v: Math.min(65, avg(rs)), status: "estimated", lines: ["Estimated from the lifts you reported during onboarding, discounted 5% and capped at 65 until verified by logged workouts.", ...lines] };
  const v = { beginner: 35, intermediate: 48, advanced: 58 }[p.experience] || 35;
  return { v, status: "estimated", lines: [`No benchmark lifts logged yet. Placeholder based on your training experience (${p.experience}). Log bench, squat, deadlift, overhead press, rows, pull-ups or push-ups to measure STR.`] };
}

const speedStd = {
  run: { male: [7, 9, 10.5, 12.5, 15], female: [6, 8, 9.5, 11, 13] },
  cycle: { male: [15, 20, 25, 30, 35], female: [13, 18, 22, 27, 32] },
  row: { male: [10, 12, 13.5, 15, 16.5], female: [9, 10.8, 12.2, 13.5, 15] },
  swim: { male: [1.5, 2, 2.5, 3, 3.6], female: [1.3, 1.8, 2.3, 2.8, 3.3] },
};
function cardioPerf(c, sex) {
  const std = speedStd[c.type];
  if (!std || !c.km || c.minutes < 10) return null;
  const s = sex === "female" ? std.female : sex === "male" ? std.male : std.male.map((v, i) => (v + std.female[i]) / 2);
  const speed = c.km / (c.minutes / 60);
  let sc = scoreFromStd(speed, s);
  if (c.minutes < 15) sc -= 5;
  return { sc, speed };
}

function attrEND(state) {
  const p = state.profile, sex = p.sex;
  const now = Date.now();
  const recent = state.cardio.filter((c) => now - parseDay(c.date).getTime() <= 42 * 864e5);
  if (recent.length) {
    const perfs = recent.map((c) => ({ c, p: cardioPerf(c, sex) })).filter((x) => x.p);
    const bestP = perfs.length ? perfs.reduce((a, b) => (b.p.sc > a.p.sc ? b : a)) : null;
    const first = Math.min(...state.cardio.map((c) => parseDay(c.date).getTime()));
    const weeks = clamp((now - Math.max(first, now - 28 * 864e5)) / (7 * 864e5), 1, 4);
    const mins = state.cardio.filter((c) => now - parseDay(c.date).getTime() <= 28 * 864e5).reduce((s, c) => s + c.minutes, 0);
    const wk = mins / weeks;
    const vol = interp(wk, [0, 60, 150, 250, 400], [25, 45, 65, 78, 88]);
    const lines = [`Weekly cardio: ${Math.round(wk)} min average over ${weeks.toFixed(1)} weeks → volume score ${Math.round(vol)}.`];
    let v;
    if (bestP) {
      v = 0.6 * bestP.p.sc + 0.4 * vol;
      lines.unshift(`Best recent performance: ${bestP.c.type} ${bestP.c.km} km in ${bestP.c.minutes} min (${bestP.p.speed.toFixed(1)} km/h) → ${Math.round(bestP.p.sc)}.`);
      lines.push("EDR = 60% best performance + 40% weekly volume.");
    } else { v = Math.min(75, vol); lines.push("No timed distance logged, so EDR uses volume only (capped at 75). Log distance with a run, ride, row or swim to measure performance."); }
    return { v, status: "measured", lines };
  }
  const lines = [], parts = [];
  if (p.fiveK > 0) { const pr = cardioPerf({ type: "run", km: 5, minutes: p.fiveK }, sex); parts.push(pr.sc * 0.95); lines.push(`Self-reported 5K of ${p.fiveK} min → ${Math.round(pr.sc * 0.95)}.`); }
  if (p.cardioMin != null && p.cardioMin !== "") { const vol = interp(+p.cardioMin, [0, 60, 150, 250, 400], [25, 45, 65, 78, 88]); parts.push(vol); lines.push(`Self-reported ${p.cardioMin} min cardio/week → ${Math.round(vol)}.`); }
  if (parts.length) return { v: Math.min(65, avg(parts)), status: "estimated", lines: ["Estimated from onboarding answers, capped at 65 until you log cardio.", ...lines] };
  return { v: 40, status: "estimated", lines: ["No endurance data yet. Neutral placeholder of 40. Log a cardio session to measure EDR."] };
}

function attrCON(state) {
  const p = state.profile;
  const plan = p.daysPerWeek || 3;
  const now = Date.now();
  const since = Math.max(0, daysBetween(p.createdAt, now)) + 1;
  const d = Math.min(28, since);
  const from = parseDay(dayKey(addDays(new Date(), -(d - 1)))).getTime();
  const done = sessionsBetween(state, from, now + 1);
  const expected = Math.max(1, (plan * d) / 7);
  const adh = Math.min(1, done / expected);
  const ws = weeklyTargetStreak(state);
  const measured = Math.min(97, 30 + 55 * adh + Math.min(10, 2.5 * ws));
  const est = 35 + 6 * (Number(p.recentWeeks) || 0);
  const b = Math.min(1, d / 14);
  const v = b * measured + (1 - b) * est;
  const lines = [
    `Sessions in the last ${d} day${d > 1 ? "s" : ""}: ${+done.toFixed(1)} of ${+expected.toFixed(1)} planned (${plan}/week) → adherence ${Math.round(adh * 100)}%.`,
    `Weeks in a row hitting your target: ${ws} → +${Math.min(10, 2.5 * ws)}.`,
    "Measured = 30 + 55 × adherence + streak bonus. Extra sessions beyond your plan add nothing, so overtraining is never rewarded.",
  ];
  if (b < 1) lines.push(`Only ${d} day${d > 1 ? "s" : ""} of history: blended ${Math.round(b * 100)}% measured with your onboarding estimate (${est}).`);
  return { v, status: blendTag(b), lines };
}

function attrPRO(state) {
  const p = state.profile;
  const now = Date.now();
  const comps = [], lines = [];
  const hist = exerciseHistory(state.workouts.filter((w) => now - w.startedAt <= 70 * 864e5));
  const rates = [];
  for (const [name, h] of Object.entries(hist)) {
    if (h.length < 2) continue;
    const span = (h[h.length - 1].t - h[0].t) / 864e5;
    if (span < 7) continue;
    const n = Math.min(2, Math.floor(h.length / 2));
    const early = Math.max(...h.slice(0, n).map((x) => (x.e1rm > 0 ? x.e1rm : x.maxReps)));
    const late = Math.max(...h.slice(-n).map((x) => (x.e1rm > 0 ? x.e1rm : x.maxReps)));
    if (early <= 0) continue;
    const pct = ((late / early - 1) * 100) / (span / 28);
    const lib = libByName(name);
    rates.push({ name, pct: clamp(pct, -20, 25), w: lib?.c ? 2 : 1 });
  }
  if (rates.length) {
    const wsum = rates.reduce((s, r) => s + r.w, 0);
    const r = rates.reduce((s, x) => s + x.pct * x.w, 0) / wsum;
    const sc = interp(r, [-5, 0, 2, 4, 7, 12], [35, 50, 60, 70, 80, 90]);
    comps.push({ sc, w: 2 });
    lines.push(`Strength trend across ${rates.length} exercise${rates.length > 1 ? "s" : ""}: ${r >= 0 ? "+" : ""}${r.toFixed(1)}% est. 1RM per 4 weeks → ${Math.round(sc)}.`);
  }
  const bl = state.body.filter((b) => b.weightKg && now - parseDay(b.date).getTime() <= 42 * 864e5).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (bl.length >= 2 && p.targetWeightKg) {
    const span = daysBetween(parseDay(bl[0].date), parseDay(bl[bl.length - 1].date));
    if (span >= 7) {
      const rate = ((bl[bl.length - 1].weightKg - bl[0].weightKg) / bl[0].weightKg / (span / 7)) * 100;
      const diff = p.targetWeightKg - bl[0].weightKg;
      let sc, desc;
      if (Math.abs(diff) < 1) { sc = interp(Math.abs(rate), [0, 0.25, 0.6, 1], [80, 78, 60, 45]); desc = "maintenance"; }
      else if (diff < 0) { const x = -rate; sc = x < 0 ? 40 : x < 0.2 ? interp(x, [0, 0.2], [50, 65]) : x <= 1.0 ? interp(x, [0.2, 0.4, 1.0], [65, 85, 85]) : interp(x, [1.0, 1.5], [75, 55]); desc = "loss"; }
      else { sc = rate < 0 ? 40 : rate < 0.1 ? 58 : rate <= 0.5 ? 82 : interp(rate, [0.5, 1.0], [72, 50]); desc = "gain"; }
      comps.push({ sc, w: 1 });
      lines.push(`Body weight ${rate >= 0 ? "+" : ""}${rate.toFixed(2)}%/week toward a ${desc} target → ${Math.round(sc)}. Sustainable rates score highest; crash rates do not.`);
    }
  }
  const runs = state.cardio.filter((c) => now - parseDay(c.date).getTime() <= 70 * 864e5).map((c) => ({ c, p: cardioPerf(c, p.sex) })).filter((x) => x.p).sort((a, b) => (a.c.date < b.c.date ? -1 : 1));
  if (runs.length >= 2) {
    const span = daysBetween(parseDay(runs[0].c.date), parseDay(runs[runs.length - 1].c.date));
    if (span >= 7) {
      const d = runs[runs.length - 1].p.sc - runs[0].p.sc;
      const sc = interp(d, [-8, 0, 3, 6, 10], [38, 50, 62, 74, 86]);
      comps.push({ sc, w: 1 });
      lines.push(`Endurance performance change: ${d >= 0 ? "+" : ""}${d.toFixed(1)} points → ${Math.round(sc)}.`);
    }
  }
  if (comps.length) {
    const v = comps.reduce((s, c) => s + c.sc * c.w, 0) / comps.reduce((s, c) => s + c.w, 0);
    return { v, status: "measured", lines: ["PRG compares your earliest and latest performances over the last 10 weeks (needs 7+ days between them).", ...lines] };
  }
  return { v: 50, status: "estimated", lines: ["Not enough history yet. Progress needs the same exercise logged at least twice, 7+ days apart, or two weigh-ins a week apart with a target weight set. Neutral 50 until then: beginners are not penalised."] };
}

const sleepScore = (h) => interp(h, [4, 5, 6, 7, 8, 9, 10, 11], [25, 40, 60, 80, 88, 88, 75, 65]);
function attrREC(state) {
  const p = state.profile;
  const now = new Date();
  const ck = [];
  for (let i = 0; i < 7; i++) { const k = dayKey(addDays(now, -i)); if (state.checkins[k]) ck.push(state.checkins[k]); }
  const lines = [];
  let base, status;
  const est = p.sleepHours ? Math.min(70, sleepScore(+p.sleepHours)) : 55;
  if (ck.length) {
    const sl = avg(ck.filter((c) => c.sleep).map((c) => sleepScore(c.sleep)));
    const en = avg(ck.map((c) => [30, 45, 60, 75, 90][c.energy - 1]));
    const so = avg(ck.map((c) => [90, 80, 65, 45, 30][c.soreness - 1]));
    const m = 0.5 * (sl || est) + 0.25 * en + 0.25 * so;
    const b = Math.min(1, ck.length / 3);
    base = b * m + (1 - b) * est;
    status = blendTag(b);
    lines.push(`${ck.length} check-in${ck.length > 1 ? "s" : ""} in the last 7 days: sleep ${Math.round(sl || est)}, energy ${Math.round(en)}, soreness ${Math.round(so)} → ${Math.round(m)} (50% sleep, 25% energy, 25% soreness).`);
    if (b < 1) lines.push(`Fewer than 3 check-ins: blended with your onboarding sleep estimate (${Math.round(est)}).`);
  } else {
    base = est; status = "estimated";
    lines.push(p.sleepHours ? `No check-ins yet. Estimated from your reported ${p.sleepHours} h sleep, capped at 70.` : "No recovery data yet. Neutral 55. Do a daily check-in to measure REC.");
  }
  const wk = state.workouts.filter((w) => now - w.startedAt <= 7 * 864e5).length;
  const plan = p.daysPerWeek || 3;
  let pen = 0;
  if (wk >= 7 || wk > plan + 2) { pen += 12; lines.push(`${wk} sessions in 7 days is well above your plan (${plan}) → −12. Recovery happens on rest days.`); }
  const act = activityDays(state);
  let run = 0, maxRun = 0;
  for (let i = 0; i < 14; i++) { if (act.has(dayKey(addDays(now, -i)))) { run++; maxRun = Math.max(maxRun, run); } else run = 0; }
  if (maxRun >= 7) { pen += 8; lines.push(`${maxRun} training days in a row without rest → −8.`); }
  const pain = state.workouts.filter((w) => w.pain && now - w.startedAt <= 14 * 864e5).length;
  if (pain) { pen += 5; lines.push(`Pain reported in ${pain} recent session${pain > 1 ? "s" : ""} → −5. Get persistent or sharp pain checked by a professional.`); }
  if (!pen) lines.push("Training load looks balanced. Rest days are never penalised.");
  return { v: Math.max(10, base - pen), status, lines };
}

export function dayTotals(day) {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const m of day?.meals || []) { t.kcal += +m.kcal || 0; t.protein += +m.p || 0; t.carbs += +m.c || 0; t.fat += +m.f || 0; }
  t.water = day?.water || 0;
  return t;
}

function attrNUT(state, targets) {
  const p = state.profile;
  const since = Math.max(0, daysBetween(p.createdAt, Date.now())) + 1;
  const win = Math.min(14, since);
  const days = [];
  for (let i = 0; i < win; i++) {
    const k = dayKey(addDays(new Date(), -i));
    const d = state.nutrition[k];
    const t = dayTotals(d);
    if (d && d.meals?.length && t.kcal >= 300) days.push({ k, t });
  }
  if (!targets) return { v: 45, status: "estimated", lines: ["Complete your profile to calculate nutrition targets."] };
  if (!days.length) return { v: 45, status: "estimated", lines: ["No food logged yet. Neutral placeholder of 45. NTR measures how consistently you hit sensible targets, not whether you eat more or less."] };
  const today = dayKey();
  const scores = days.map(({ k, t }) => {
    const dev = Math.abs(t.kcal - targets.kcal) / targets.kcal;
    let cal = dev <= 0.1 ? 100 : dev <= 0.2 ? 75 : dev <= 0.3 ? 50 : 30;
    const pr = t.protein / targets.protein;
    let pro = pr >= 0.9 ? 100 : pr >= 0.75 ? 75 : pr >= 0.5 ? 50 : 25;
    if (k === today && t.kcal < targets.kcal) { cal = Math.max(cal, 75); pro = Math.max(pro, 75); }
    const wat = Math.min(100, (t.water / targets.water) * 100);
    return 0.45 * cal + 0.45 * pro + 0.1 * wat;
  });
  const q = avg(scores);
  const cov = days.length / win;
  const m = Math.min(97, 25 + 70 * (q / 100) * Math.pow(cov, 0.7));
  const b = Math.min(1, win / 3);
  const v = b * m + (1 - b) * 45;
  const lines = [
    `Logged ${days.length} of the last ${win} day${win > 1 ? "s" : ""} (coverage ${Math.round(cov * 100)}%).`,
    `Average day quality ${Math.round(q)}/100: calories within ±10% of ${targets.kcal} kcal and protein ≥90% of ${targets.protein} g score full marks; water adds 10%.`,
    "NTR = 25 + 70 × quality × coverage^0.7. Eating far above or below target lowers it either way.",
  ];
  if (b < 1) lines.push("Under 3 days of history: blended with a neutral 45.");
  return { v, status: blendTag(b), lines };
}

export function computeRating(state) {
  const p = state.profile;
  if (!p) return null;
  const bw = latestWeight(state) || p.weightKg || 75;
  const targets = nutritionTargets({ ...p, weightKg: bw });
  const a = { STR: attrSTR(state, bw), END: attrEND(state), CON: attrCON(state), PRO: attrPRO(state), REC: attrREC(state), NUT: attrNUT(state, targets) };
  for (const k in a) {
    if (a[k].status === "estimated") a[k].v = Math.min(a[k].v, 65);
    a[k].v = Math.round(clamp(a[k].v, 1, 99));
  }
  const W = GOALS[p.goal].weights;
  let ovr = 0;
  for (const k in W) ovr += W[k] * a[k].v;
  const workouts = state.workouts.length;
  const days = daysBetween(p.createdAt, Date.now()) + 1;
  const provisional = workouts < 3 || days < 7;
  const raw = ovr;
  if (provisional) ovr = Math.min(ovr, 64);
  ovr = Math.round(ovr);
  const measuredShare = Object.keys(W).reduce((s, k) => s + (a[k].status === "measured" ? W[k] : a[k].status === "partial" ? W[k] / 2 : 0), 0);
  return { ovr, raw, attrs: a, weights: W, provisional, provisionalWhy: provisional ? `Provisional until you have logged 3 workouts and used Fodder for 7 days (${Math.min(workouts, 3)}/3 workouts, day ${Math.min(days, 7)}/7). Capped at 64 meanwhile.` : null, tier: tierOf(ovr), measuredShare, targets };
}

export function archetype(r) {
  if (!r || r.provisional) return "Prospect";
  const e = Object.entries(r.attrs).map(([k, x]) => [k, x.v]).sort((a, b) => b[1] - a[1]);
  const vals = e.map((x) => x[1]);
  if (Math.max(...vals) - Math.min(...vals) <= 8) return "All-Rounder";
  const [a, b] = [e[0][0], e[1][0]];
  if ((a === "STR" && b === "END") || (a === "END" && b === "STR")) return "Hybrid Athlete";
  return { STR: "Powerhouse", END: "Engine", CON: "Grinder", PRO: "Riser", REC: "Tactician", NUT: "Fuel Specialist" }[a];
}

export function latestWeight(state) {
  const b = [...state.body].filter((x) => x.weightKg).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  return b?.weightKg || state.profile?.weightKg;
}

export function xpLevel(state) {
  const prs = computePRs(state.workouts).length;
  let sets = 0;
  for (const w of state.workouts) sets += workoutStats(w).sets;
  const nutDays = Object.values(state.nutrition).filter((d) => d.meals?.length).length;
  const xp = state.workouts.length * 100 + sets * 2 + prs * 25 + state.cardio.length * 60 + nutDays * 15 + Object.keys(state.checkins).length * 10 + state.body.length * 10;
  const level = Math.floor(Math.sqrt(xp / 150)) + 1;
  const cur = 150 * (level - 1) ** 2, nxt = 150 * level ** 2;
  return { xp, level, pct: (xp - cur) / (nxt - cur), toNext: nxt - xp };
}

export function focusAttribute(r) {
  const opts = Object.entries(r.weights).map(([k, w]) => ({ k, w, room: 99 - r.attrs[k].v, v: r.attrs[k].v })).filter((x) => x.room > 5);
  opts.sort((a, b) => b.w * Math.min(b.room, 20) - a.w * Math.min(a.room, 20));
  return opts[0];
}

export const ATTR_TIPS = {
  STR: "Log your main compound lifts (squat, bench, deadlift, overhead press, rows, pull-ups) and progress them with double progression.",
  END: "Log cardio with distance and time. Build weekly minutes toward 150+, mostly at an easy conversational pace.",
  CON: "Hit your planned sessions every week. Extra sessions beyond the plan do not count, so pick a schedule you can sustain.",
  PRO: "Repeat the same key exercises week to week and beat last time by a rep or a small load jump.",
  REC: "Do the daily check-in, aim for 7–9 h sleep, and keep at least one full rest day each week.",
  NUT: "Log food daily. Landing within 10% of your calorie target and 90% of protein scores best.",
};

// ---------------------------------------------------------------- progressive overload
export function suggestion(state, exName, presc) {
  const lib = libByName(exName);
  const hist = exerciseHistory(state.workouts)[exName] || [];
  const ck = state.checkins[dayKey()];
  if (!hist.length) {
    const rep = state.profile?.lifts || {};
    const key = lib?.lift && !lib.db && lib.f === 1 ? lib.lift : null;
    const x = key && rep[key];
    if (x && x.w > 0 && x.r > 0 && presc) {
      const w = round(e1rm(x.w, x.r) / (1 + (presc.repHigh + 2) / 30), 2.5);
      return { type: "estimate", w, text: `Starting estimate from your reported ${x.w} kg × ${x.r}. Adjust if the first set feels off.` };
    }
    return { type: "none", text: presc ? `First time: pick a weight you can lift for ${presc.repHigh} reps with about 2 reps to spare.` : "First time logging this exercise." };
  }
  const last = hist[hist.length - 1];
  const prev = hist[hist.length - 2];
  const top = last.top;
  if (last.pain) return { type: "hold", w: top, text: "You reported pain last session. Keep the load the same or lighter and stop if it returns. Persistent pain should be checked by a professional." };
  if (ck && (ck.energy <= 2 || ck.soreness >= 4)) return { type: "hold", w: top, text: "Today's check-in shows low energy or high soreness. Repeat last session's load rather than pushing." };
  if (!presc) return { type: "info", w: top, text: `Last time: ${last.sets.map((s) => `${round(s.w || 0, 0.5)}×${s.r}`).join(", ")}.` };
  const atTop = last.sets.filter((s) => (s.w || 0) === top);
  if (!top) {
    const mx = last.maxReps;
    return mx >= presc.repHigh ? { type: "increase", w: 0, text: `You hit ${mx} reps. Add load (vest, plate or slower tempo) or aim for ${mx + 1}+.` } : { type: "reps", w: 0, text: `Beat ${mx} reps on your best set.` };
  }
  const allTop = atTop.length >= Math.min(presc.sets, last.sets.length) && atTop.every((s) => s.r >= presc.repHigh);
  if (allTop && !(last.rpe >= 10)) {
    const lower = ["quads", "hamstrings", "glutes"].includes(lib?.m) && lib?.c;
    const inc = lib?.db ? 2 : lower ? 5 : 2.5;
    return { type: "increase", w: top + inc, text: `All sets hit ${presc.repHigh}+ reps at ${round(top, 0.5)} kg. Go up to ${round(top + inc, 0.5)} kg and work back up the rep range.` };
  }
  const missed = atTop.filter((s) => s.r < presc.repLow).length;
  if (missed >= 2) {
    const prevMissed = prev && prev.top === top && prev.sets.filter((s) => (s.w || 0) === top && s.r < presc.repLow).length >= 2;
    if (prevMissed) return { type: "deload", w: round(top * 0.9, 2.5), text: `Two sessions below ${presc.repLow} reps at ${round(top, 0.5)} kg. Drop about 10% and rebuild with clean reps.` };
    return { type: "hold", w: top, text: `Below ${presc.repLow} reps on ${missed} sets last time. Repeat ${round(top, 0.5)} kg and aim to reach ${presc.repLow}+ on every set.` };
  }
  return { type: "reps", w: top, text: `Stay at ${round(top, 0.5)} kg and add a rep where you can (target ${presc.repHigh} on every set).` };
}

// ---------------------------------------------------------------- achievements
export function achievements(state) {
  const prs = computePRs(state.workouts);
  const r = computeRating(state);
  const bw = latestWeight(state) || 75;
  const wsorted = [...state.workouts].sort((a, b) => a.startedAt - b.startedAt);
  let strengthHit = null;
  const thr = state.profile?.sex === "female" ? { bench: 0.6, squat: 1.0, deadlift: 1.25 } : { bench: 1.0, squat: 1.5, deadlift: 1.75 };
  for (const w of wsorted) { for (const ex of w.exercises) { const l = libByName(ex.name); if (!l?.lift || !thr[l.lift]) continue; for (const s of completedSets(ex)) if (e1rm(s.w, s.r) * l.f >= thr[l.lift] * bw) strengthHit = strengthHit || w.startedAt; } }
  const nutDays = Object.entries(state.nutrition).filter(([, d]) => d.meals?.length).length;
  const waterDays = Object.entries(state.nutrition).filter(([, d]) => r?.targets && d.water >= r.targets.water).length;
  const st = streak(state);
  const wts = weeklyTargetStreak(state);
  const maxWeekCardio = (() => { const m = {}; for (const c of state.cardio) { const k = dayKey(weekStart(parseDay(c.date))); m[k] = (m[k] || 0) + c.minutes; } return Math.max(0, ...Object.values(m)); })();
  const best = state.bestStreak || 0;
  const hiOvr = Math.max(0, ...(state.ratingHistory || []).map((h) => h.ovr));
  return [
    { k: "first", name: "First Workout", desc: "Log your first workout", done: wsorted.length >= 1, prog: [Math.min(1, wsorted.length), 1], at: wsorted[0]?.startedAt },
    { k: "streak7", name: "Seven-Day Streak", desc: "7 days in a row of training or logged rest", done: Math.max(st, best) >= 7, prog: [Math.min(7, Math.max(st, best)), 7] },
    { k: "pr", name: "First Personal Record", desc: "Beat a previous best", done: prs.length > 0, prog: [Math.min(1, prs.length), 1], at: prs[0]?.t },
    { k: "ten", name: "Ten Down", desc: "Complete 10 workouts", done: wsorted.length >= 10, prog: [Math.min(10, wsorted.length), 10] },
    { k: "hundred", name: "100 Workouts", desc: "Complete 100 workouts", done: wsorted.length >= 100, prog: [Math.min(100, wsorted.length), 100] },
    { k: "king", name: "Consistency King", desc: "Hit your weekly target 4 weeks running", done: wts >= 4 || (state.bestWeekStreak || 0) >= 4, prog: [Math.min(4, Math.max(wts, state.bestWeekStreak || 0)), 4] },
    { k: "strength", name: "Strength Milestone", desc: state.profile?.sex === "female" ? "Est. 1RM: bench 0.6×, squat 1×, or deadlift 1.25× bodyweight" : "Est. 1RM: bench 1×, squat 1.5×, or deadlift 1.75× bodyweight", done: !!strengthHit, prog: [strengthHit ? 1 : 0, 1], at: strengthHit },
    { k: "engine", name: "Engine Room", desc: "150 cardio minutes in one week", done: maxWeekCardio >= 150, prog: [Math.min(150, maxWeekCardio), 150] },
    { k: "fuel", name: "Fuel Log", desc: "Log nutrition on 7 days", done: nutDays >= 7, prog: [Math.min(7, nutDays), 7] },
    { k: "hydro", name: "Hydrated", desc: "Hit your water target on 7 days", done: waterDays >= 7, prog: [Math.min(7, waterDays), 7] },
    { k: "silver", name: "Silver Card", desc: "Reach a 60+ rating", done: hiOvr >= 60, prog: [Math.min(60, hiOvr), 60] },
    { k: "gold", name: "Gold Card", desc: "Reach a 70+ rating", done: hiOvr >= 70, prog: [Math.min(70, hiOvr), 70] },
  ];
}

// ---------------------------------------------------------------- food library (approximate, per serving)
export const FOODS = [
  ["Chicken breast, cooked (150 g)", 248, 46, 0, 5], ["Salmon fillet, cooked (150 g)", 312, 33, 0, 19], ["Lean ground beef 90% (150 g cooked)", 330, 39, 0, 18],
  ["Eggs, large (2)", 143, 13, 1, 10], ["Egg whites (200 ml)", 104, 22, 1, 0], ["Greek yogurt 0% (200 g)", 118, 20, 7, 1],
  ["Cottage cheese 2% (200 g)", 180, 24, 8, 5], ["Whey protein (1 scoop, 30 g)", 120, 24, 3, 1.5], ["Tofu, firm (150 g)", 216, 23, 4, 13],
  ["Canned tuna in water (1 can, 120 g)", 132, 29, 0, 1], ["Oats, dry (60 g)", 228, 8, 40, 4], ["White rice, cooked (1 cup)", 205, 4, 45, 0.4],
  ["Brown rice, cooked (1 cup)", 218, 5, 46, 1.6], ["Pasta, cooked (1 cup)", 220, 8, 43, 1.3], ["Potato, baked (medium)", 161, 4, 37, 0.2],
  ["Sweet potato, baked (medium)", 112, 2, 26, 0.1], ["Whole-wheat bread (2 slices)", 160, 8, 28, 2], ["Banana (medium)", 105, 1, 27, 0.4],
  ["Apple (medium)", 95, 0.5, 25, 0.3], ["Blueberries (1 cup)", 84, 1, 21, 0.5], ["Broccoli (1 cup)", 31, 2.5, 6, 0.3],
  ["Mixed salad with olive oil (bowl)", 150, 2, 6, 13], ["Avocado (half)", 120, 1.5, 6, 11], ["Peanut butter (2 tbsp)", 190, 7, 7, 16],
  ["Almonds (28 g)", 164, 6, 6, 14], ["Olive oil (1 tbsp)", 119, 0, 0, 13.5], ["Milk 2% (250 ml)", 125, 8, 12, 5],
  ["Cheddar cheese (30 g)", 120, 7, 0.4, 10], ["Protein bar (typical)", 210, 20, 22, 7], ["Lentils, cooked (1 cup)", 230, 18, 40, 0.8],
  ["Black beans, cooked (1 cup)", 227, 15, 41, 0.9], ["Hummus (4 tbsp)", 140, 4, 12, 9], ["Dark chocolate (20 g)", 120, 1.5, 9, 8.5],
].map(([n, kcal, p, c, f]) => ({ n, kcal, p, c, f }));

// ---------------------------------------------------------------- state shell
export const emptyState = () => ({
  v: 1, profile: null, program: null, nextDay: 0, workouts: [], active: null, cardio: [], body: [], nutrition: {}, checkins: {},
  ratingHistory: [], lastSeenOvr: null, chat: [], bestStreak: 0, bestWeekStreak: 0, updatedAt: 0,
});

export function validateImport(obj) {
  if (!obj || typeof obj !== "object") throw new Error("That file isn't a Fodder backup.");
  const s = obj.nofodder || obj.fodder ? obj.data : obj;
  if (!s || typeof s !== "object" || !("workouts" in s) || !Array.isArray(s.workouts)) throw new Error("Backup is missing workout data.");
  const out = { ...emptyState(), ...s };
  for (const k of ["workouts", "cardio", "body", "ratingHistory", "chat"]) if (!Array.isArray(out[k])) out[k] = [];
  for (const k of ["nutrition", "checkins"]) if (!out[k] || typeof out[k] !== "object") out[k] = {};
  return out;
}
