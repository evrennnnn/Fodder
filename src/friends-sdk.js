// Fodder Friends: the only file that talks to Firebase. Bundled separately (friends-sdk.js) and loaded
// only when the Friends tab is used, so the rest of the app stays small and works offline.
import { initializeApp } from "firebase/app";
import {
  initializeAuth, browserLocalPersistence, indexedDBLocalPersistence, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, deleteUser,
} from "firebase/auth";
import {
  initializeFirestore, doc, getDoc, getDocs, setDoc, deleteDoc, updateDoc, addDoc, collection, query, where, orderBy, limit,
  onSnapshot, writeBatch, serverTimestamp,
} from "firebase/firestore";

const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;
const errText = (e) => {
  const c = e?.code || "";
  if (c.includes("email-already-in-use")) return "That email already has an account. Try signing in.";
  if (c.includes("invalid-email")) return "That email doesn't look right.";
  if (c.includes("weak-password")) return "Use at least 6 characters for your password.";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found")) return "Email or password is wrong.";
  if (c.includes("too-many-requests")) return "Too many tries. Wait a minute and try again.";
  if (c.includes("network") || c.includes("unavailable")) return "No connection. Check your internet and try again.";
  if (c.includes("permission-denied")) return "That isn't allowed.";
  return e?.message || "Something went wrong.";
};

// gzip + base64 when the browser supports it (iPhone iOS 16.4+), plain text otherwise
async function pack(json) {
  if (typeof CompressionStream === "undefined") return { enc: "raw", data: json };
  const buf = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  const bytes = new Uint8Array(buf); let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { enc: "gz64", data: btoa(bin) };
}
async function unpack(enc, data) {
  if (enc !== "gz64") return data;
  const bin = atob(data), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}

function create(config) {
  const app = initializeApp(config, "fodder");
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
  const uid = () => auth.currentUser?.uid;
  const wrap = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { const err = new Error(errText(e)); err.code = e?.code; throw err; } };

  const api = {
    // ---- account
    onAuth(cb) { return onAuthStateChanged(auth, async (u) => {
      if (!u) return cb({ user: null, profile: null });
      const p = await getDoc(doc(db, "users", u.uid)).catch(() => null);
      cb({ user: { uid: u.uid, email: u.email }, profile: p?.exists() ? { uid: u.uid, ...p.data() } : null });
    }); },
    usernameFree: wrap(async (name) => !(await getDoc(doc(db, "usernames", name.toLowerCase()))).exists()),
    signUp: wrap(async (email, password) => { await createUserWithEmailAndPassword(auth, email.trim(), password); }),
    // claim a username and create the profile in one go; fails if the name is taken
    claimUsername: wrap(async (name, card) => {
      const lower = name.toLowerCase();
      if (!USERNAME_RE.test(lower)) throw new Error("3–20 letters, numbers, _ or .");
      if ((await getDoc(doc(db, "usernames", lower))).exists()) throw new Error("That username is taken.");
      const b = writeBatch(db);
      b.set(doc(db, "usernames", lower), { uid: uid() });
      b.set(doc(db, "users", uid()), { username: name, usernameLower: lower, ovr: card?.ovr ?? 0, tier: card?.tier ?? "bronze", createdAt: serverTimestamp() });
      try { await b.commit(); } catch (e) { if (e?.code === "permission-denied") throw new Error("That username is taken."); throw e; }
      return { uid: uid(), username: name, usernameLower: lower, ovr: card?.ovr ?? 0, tier: card?.tier ?? "bronze" };
    }),
    signIn: wrap(async (email, password) => { await signInWithEmailAndPassword(auth, email.trim(), password); }),
    signOut: wrap(async () => { await signOut(auth); }),
    resetPassword: wrap(async (email) => { await sendPasswordResetEmail(auth, email.trim()); }),
    // ---- cloud backup: the whole app state, gzipped and split into parts (Firestore docs max out at 1 MB)
    saveBackup: wrap(async (json, updatedAt) => {
      const me = uid(); if (!me) throw new Error("Not signed in.");
      const packed = await pack(json);
      const CH = 700000, parts = [];
      for (let i = 0; i < packed.data.length; i += CH) parts.push(packed.data.slice(i, i + CH));
      const prev = await getDoc(doc(db, "backups", me)).catch(() => null);
      const old = prev?.exists() ? prev.data().parts || 0 : 0;
      const b = writeBatch(db);
      parts.forEach((d, i) => b.set(doc(db, "backups", me, "parts", String(i)), { d }));
      for (let i = parts.length; i < old; i++) b.delete(doc(db, "backups", me, "parts", String(i)));
      b.set(doc(db, "backups", me), { parts: parts.length, enc: packed.enc, bytes: json.length, updatedAt, savedAt: serverTimestamp() });
      await b.commit();
      return updatedAt;
    }),
    backupInfo: wrap(async () => { const m = await getDoc(doc(db, "backups", uid())); return m.exists() ? { updatedAt: m.data().updatedAt, bytes: m.data().bytes } : null; }),
    loadBackup: wrap(async () => {
      const me = uid(); const m = await getDoc(doc(db, "backups", me));
      if (!m.exists()) return null;
      const { parts, enc, updatedAt } = m.data();
      const ps = await Promise.all(Array.from({ length: parts }, (_, i) => getDoc(doc(db, "backups", me, "parts", String(i)))));
      const data = ps.map((x) => x.data()?.d || "").join("");
      return { updatedAt, json: await unpack(enc, data) };
    }),
    // public card on your profile: rating, tier and the details friends see on your profile page
    updateCard: wrap(async (card) => { if (uid()) await updateDoc(doc(db, "users", uid()), { ovr: card.ovr, tier: card.tier, ...(card.card ? { card: card.card } : {}) }); }),
    getUser: wrap(async (id) => { const u = await getDoc(doc(db, "users", id)); return u.exists() ? { uid: id, ...u.data() } : null; }),
    // that person's posts you're allowed to see
    onUserPosts(id, cb) {
      return onSnapshot(query(collection(db, "posts"), where("audience", "array-contains", uid()), where("uid", "==", id), limit(90)),
        (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: d.data().createdAt?.toMillis?.() ?? Date.now() })).sort((a, b) => b.createdAt - a.createdAt)), () => cb([]));
    },

    // ---- friends
    findUser: wrap(async (name) => {
      const lower = name.trim().replace(/^@/, "").toLowerCase();
      const m = await getDoc(doc(db, "usernames", lower));
      if (!m.exists()) return null;
      const u = await getDoc(doc(db, "users", m.data().uid));
      return u.exists() ? { uid: m.data().uid, ...u.data() } : null;
    }),
    sendRequest: wrap(async (to, me) => {
      if (to.uid === uid()) throw new Error("That's you.");
      // if they already asked you, accepting is the same thing
      const theirs = await getDoc(doc(db, "friendRequests", `${to.uid}_${uid()}`));
      if (theirs.exists()) return api.accept({ id: theirs.id, ...theirs.data() });
      await setDoc(doc(db, "friendRequests", `${uid()}_${to.uid}`), { from: uid(), to: to.uid, fromName: me.username, toName: to.username, at: serverTimestamp() });
      return "sent";
    }),
    onRequests(cb) {
      let inc = [], out = [];
      const emit = () => cb({ incoming: inc, outgoing: out });
      const a = onSnapshot(query(collection(db, "friendRequests"), where("to", "==", uid())), (s) => { inc = s.docs.map((d) => ({ id: d.id, ...d.data() })); emit(); }, () => {});
      const b = onSnapshot(query(collection(db, "friendRequests"), where("from", "==", uid())), (s) => { out = s.docs.map((d) => ({ id: d.id, ...d.data() })); emit(); }, () => {});
      return () => { a(); b(); };
    },
    accept: wrap(async (req) => {
      const me = uid(), them = req.from;
      const b = writeBatch(db);
      b.set(doc(db, "users", me, "friends", them), { username: req.fromName, since: serverTimestamp() });
      b.set(doc(db, "users", them, "friends", me), { username: req.toName, since: serverTimestamp() });
      await b.commit();
      await deleteDoc(doc(db, "friendRequests", req.id));
      return "friends";
    }),
    decline: wrap(async (req) => { await deleteDoc(doc(db, "friendRequests", req.id)); }),
    onFriends(cb) {
      return onSnapshot(collection(db, "users", uid(), "friends"), async (s) => {
        const list = await Promise.all(s.docs.map(async (d) => {
          const u = await getDoc(doc(db, "users", d.id)).catch(() => null);
          return { uid: d.id, username: d.data().username, ...(u?.exists() ? u.data() : {}) };
        }));
        cb(list.sort((a, b) => a.username.localeCompare(b.username)));
      }, () => cb([]));
    },
    removeFriend: wrap(async (fid) => {
      const b = writeBatch(db);
      b.delete(doc(db, "users", uid(), "friends", fid));
      b.delete(doc(db, "users", fid, "friends", uid()));
      await b.commit();
    }),

    // ---- posts: each post lists who can see it (you + your friends when you posted)
    // extra: { image: "data:image/jpeg;base64,...", song: {title, artist, art, preview, url} }
    createPost: wrap(async (me, workout, caption, extra = {}) => {
      const fr = await getDocs(collection(db, "users", uid(), "friends"));
      const audience = [uid(), ...fr.docs.map((d) => d.id)].slice(0, 30);
      const ref = doc(collection(db, "posts"));
      const b = writeBatch(db);
      b.set(ref, {
        uid: uid(), username: me.username, ovr: me.ovr ?? 0, tier: me.tier ?? "bronze",
        audience, workout, caption: (caption || "").slice(0, 280), createdAt: serverTimestamp(),
        hasImage: !!extra.image, imgRatio: extra.ratio || null, song: extra.song || null,
      });
      // the image lives in its own document so the feed list stays light
      if (extra.image) b.set(doc(db, "posts", ref.id, "media", "0"), { d: extra.image });
      await b.commit();
      return ref.id;
    }),
    getPostImage: wrap(async (pid) => { const m = await getDoc(doc(db, "posts", pid, "media", "0")); return m.exists() ? m.data().d : null; }),
    deletePost: wrap(async (pid) => {
      const b = writeBatch(db);
      b.delete(doc(db, "posts", pid, "media", "0"));
      b.delete(doc(db, "posts", pid));
      await b.commit();
    }),
    onFeed(cb, onErr) {
      const me = uid();
      let unsub = null;
      const sorted = (s) => s.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: d.data().createdAt?.toMillis?.() ?? Date.now() })).sort((a, b) => b.createdAt - a.createdAt);
      // newest first needs a Firestore index; until it exists, fall back to sorting on the phone
      unsub = onSnapshot(query(collection(db, "posts"), where("audience", "array-contains", me), orderBy("createdAt", "desc"), limit(50)), (s) => cb(sorted(s)), (e) => {
        if (e?.code === "failed-precondition") {
          unsub = onSnapshot(query(collection(db, "posts"), where("audience", "array-contains", me), limit(200)), (s) => cb(sorted(s).slice(0, 50)), (e2) => onErr?.(errText(e2)));
        } else onErr?.(errText(e));
      });
      return () => unsub && unsub();
    },
    onLikes(pid, cb) { return onSnapshot(collection(db, "posts", pid, "likes"), (s) => cb(s.docs.map((d) => ({ uid: d.id, ...d.data() }))), () => cb([])); },
    like: wrap(async (pid, me) => { await setDoc(doc(db, "posts", pid, "likes", uid()), { username: me.username, at: serverTimestamp() }); }),
    unlike: wrap(async (pid) => { await deleteDoc(doc(db, "posts", pid, "likes", uid())); }),
    onComments(pid, cb) {
      return onSnapshot(query(collection(db, "posts", pid, "comments"), orderBy("at", "asc")), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data(), at: d.data().at?.toMillis?.() ?? Date.now() }))), () => cb([]));
    },
    comment: wrap(async (pid, me, text) => { await addDoc(collection(db, "posts", pid, "comments"), { uid: uid(), username: me.username, text: text.trim().slice(0, 300), at: serverTimestamp() }); }),
    deleteComment: wrap(async (pid, cid) => { await deleteDoc(doc(db, "posts", pid, "comments", cid)); }),
  };
  return api;
}

window.FodderFriendsSDK = { create };
