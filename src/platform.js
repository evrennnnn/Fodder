// Storage: everything lives in this device's browser storage. Backups are JSON files.
import { emptyState, validateImport, dayKey } from "./engine.js";

const LS_KEY = "nofodder.v1"; // kept from the original name so existing data loads

export function canStore() {
  try { localStorage.setItem("fd.t", "1"); localStorage.removeItem("fd.t"); return true; } catch (e) { return false; }
}
export function loadLocal() {
  try { const raw = localStorage.getItem(LS_KEY); if (raw) return validateImport(JSON.parse(raw)); } catch (e) {}
  return null;
}
let timer = null, pending = null;
function flush() { clearTimeout(timer); if (!pending) return; try { localStorage.setItem(LS_KEY, JSON.stringify(pending)); } catch (e) {} pending = null; }
export function saveLocal(state) {
  pending = state;
  clearTimeout(timer);
  timer = setTimeout(flush, 200);
}
// write immediately when the app is closed or sent to the background
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
}
// ask the browser not to evict our data when storage is tight
export function requestPersist() { try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {} }

export const backupJSON = (state) => JSON.stringify({ nofodder: 1, app: "Fodder", exportedAt: new Date().toISOString(), data: state });

// Share sheet on iPhone (Save to Files, AirDrop…), plain download elsewhere.
export async function saveBackupFile(state) {
  const name = `fodder-backup-${dayKey()}.json`;
  const blob = new Blob([backupJSON(state)], { type: "application/json" });
  try {
    const file = new File([blob], name, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "Fodder backup" }); return "shared"; }
  } catch (e) { if (e && e.name === "AbortError") return "cancelled"; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}
export { emptyState };
