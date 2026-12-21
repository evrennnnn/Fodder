// Account: sign in at first launch, and keep a cloud backup of everything in Fodder.
import { validateImport } from "./engine.js";
import { backupJSON } from "./platform.js";
import { useAccount, AccountForm, accountRemembered } from "./friends.jsx";
import { Logo } from "./logo.jsx";
import { Icon, Sheet } from "./ui.jsx";

const { useState, useEffect, useRef } = React;

export const skippedAccount = () => { try { return localStorage.getItem("fodder.noacct") === "1"; } catch (e) { return false; } };
const setSkipped = (v) => { try { v ? localStorage.setItem("fodder.noacct", "1") : localStorage.removeItem("fodder.noacct"); } catch (e) {} };
export const lastCloudAt = () => { try { return +localStorage.getItem("fodder.cloudAt") || 0; } catch (e) { return 0; } };
const setCloudAt = (t) => { try { localStorage.setItem("fodder.cloudAt", String(t)); } catch (e) {} };

// First screen on a new install: create an account or sign in (which brings your data back).
export function AccountGate({ onSkip, onRestoreFile }) {
  const acct = useAccount(true);
  return (
    <div className="scroll onb acct-gate">
      <div className="acct-hero">
        <Logo size={64} />
        <div className="h1" style={{ marginTop: 18 }}>Welcome to Fodder</div>
        <div className="muted" style={{ marginTop: 6 }}>Make an account to back up your training and add friends. Signing in on a new phone brings everything back.</div>
      </div>
      {acct.err ? <div className="card stack"><div className="small bad">{acct.err}</div><button className="btn ghost" onClick={acct.retry}>Try again</button></div>
        : !acct.api || acct.auth === undefined ? <div className="fr-loading"><div className="spinner" /></div>
        : <AccountForm api={acct.api} r={null} onSignedIn={({ profile }) => { setSkipped(false); if (profile) acct.setProfile(profile); }} />}
      <div className="acct-alt">
        <button className="link small" onClick={() => { setSkipped(true); onSkip(); }}>Continue without an account</button>
        <button className="link small" onClick={onRestoreFile}>Restore from a backup file</button>
      </div>
    </div>
  );
}

// Waits for sign-in, then: restores if this phone is empty, asks if the cloud copy is newer, and keeps the cloud copy current.
export function useCloudSync({ state, setState, toast, enabled }) {
  const acct = useAccount(enabled);
  const uid = acct.auth?.user?.uid;
  const [checked, setChecked] = useState(null); // uid that's been compared with the cloud
  const [newer, setNewer] = useState(null); // { updatedAt, json } waiting for a decision
  const [busy, setBusy] = useState(false);
  const latest = useRef(state); latest.current = state;
  const saving = useRef(false), savedAt = useRef(0);

  // compare once per sign-in
  useEffect(() => {
    if (!uid || !acct.api || checked === uid) return;
    let gone = false;
    (async () => {
      try {
        const info = await acct.api.backupInfo();
        const local = latest.current;
        if (!info) { if (!gone) setChecked(uid); return; }
        const localAt = local.updatedAt || 0;
        if (!local.profile || info.updatedAt > localAt + 5000) {
          const b = await acct.api.loadBackup();
          if (gone || !b) return;
          if (!local.profile) { setState({ ...validateImport(JSON.parse(b.json)) }); setCloudAt(b.updatedAt); toast?.({ text: "Your data is back from your account backup." }); }
          else setNewer(b);
        } else savedAt.current = info.updatedAt;
      } catch (e) { /* offline: try again next time */ }
      if (!gone) setChecked(uid);
    })();
    return () => { gone = true; };
  }, [uid, acct.api]);

  const backupNow = async (manual) => {
    const s = latest.current;
    if (!acct.api || !uid || !s.profile || saving.current) return;
    if (!manual && (s.updatedAt || 0) <= savedAt.current) return;
    saving.current = true; if (manual) setBusy(true);
    try { await acct.api.saveBackup(backupJSON(s), s.updatedAt || Date.now()); savedAt.current = s.updatedAt || Date.now(); setCloudAt(Date.now()); if (manual) toast?.({ text: "Backed up to your account." }); }
    catch (e) { if (manual) toast?.({ text: "Backup failed: " + e.message }); }
    saving.current = false; if (manual) setBusy(false);
  };

  // a few seconds after changes settle, and right away when the app goes to the background
  const ready = uid && checked === uid && !newer;
  useEffect(() => { if (!ready) return; const t = setTimeout(() => backupNow(false), 6000); return () => clearTimeout(t); }, [state, ready]);
  useEffect(() => {
    if (!ready) return;
    const h = () => document.visibilityState === "hidden" && backupNow(false);
    document.addEventListener("visibilitychange", h); return () => document.removeEventListener("visibilitychange", h);
  }, [ready]);

  const resolveNewer = (useCloud) => {
    if (useCloud && newer) { setState({ ...validateImport(JSON.parse(newer.json)) }); setCloudAt(newer.updatedAt); toast?.({ text: "Restored the newer backup." }); }
    setNewer(null);
  };
  return { acct, uid, checked: !uid || checked === uid, newer, resolveNewer, backupNow: () => backupNow(true), busy };
}

export function NewerBackupSheet({ newer, onPick }) {
  return (
    <Sheet title="Newer backup found" onClose={() => onPick(false)}>
      <div className="stack">
        <div className="small muted">Your account has a backup from {new Date(newer.updatedAt).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}, newer than what's on this phone. Restoring replaces this phone's data with it.</div>
        <button className="btn primary block" onClick={() => onPick(true)}>Restore the newer backup</button>
        <button className="btn ghost block" onClick={() => onPick(false)}>Keep this phone's data</button>
      </div>
    </Sheet>
  );
}

// Settings section
export function AccountSettings({ sync, onSignIn }) {
  const { acct } = sync;
  const ago = (t) => { if (!t) return "not yet"; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(); };
  if (!acct.configured) return null;
  const p = acct.auth?.profile, signed = !!acct.auth?.user;
  return (
    <div className="section">
      <div className="h2">Account</div>
      {signed ? (
        <div className="card stack">
          <div className="between"><b style={{ fontSize: 17 }}>{p ? `@${p.username}` : "Signed in"}</b><span className="tiny muted">{lastCloudAt() ? <><Icon n="check" s={13} /> Backed up {ago(lastCloudAt())}</> : "Not backed up yet"}</span></div>
          <div className="tiny muted">Everything in Fodder backs up to your account automatically. Sign in on a new phone to get it all back.</div>
          <div className="grid2">
            <button className="btn ghost sm" onClick={sync.backupNow} disabled={sync.busy}>{sync.busy ? "Backing up…" : "Back up now"}</button>
            <button className="btn ghost sm" onClick={() => { if (confirm("Sign out? Your data stays on this phone, but stops backing up until you sign in again.")) acct.api.signOut(); }}>Sign out</button>
          </div>
        </div>
      ) : (
        <div className="card stack">
          <div className="small muted">Sign in to back up everything to your account and use Friends.</div>
          <button className="btn primary sm" onClick={onSignIn}>Sign in or create account</button>
        </div>
      )}
    </div>
  );
}

export function AccountOverlay({ onClose, sync }) {
  const acct = sync.acct;
  return (
    <div className="overlay">
      <div className="scroll">
        <div className="between" style={{ marginBottom: 14 }}><div className="h1">Account</div><button className="btn subtle sm" onClick={onClose} aria-label="Close"><Icon n="x" s={18} /></button></div>
        {!acct.api || acct.auth === undefined ? <div className="fr-loading"><div className="spinner" /></div>
          : <AccountForm api={acct.api} r={null} startMode="in" onSignedIn={({ profile }) => { if (profile) acct.setProfile(profile); onClose(); }} />}
      </div>
    </div>
  );
}
