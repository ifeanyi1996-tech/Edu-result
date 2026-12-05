import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { loadDB, saveDB, syncFromFirestore, hasPendingWrite } from "../utils/db";
import { isTeacherEmail } from "../utils/firebaseAuth";

// ─── DB Context ──────────────────────────────────────────────────────────────
// On every login (admin or teacher), pulls the latest data from Firestore.
// Writes go to both localStorage (instant) and Firestore (async).

const DBContext = createContext(null);

export function DBProvider({ children }) {
  const [db,      setDb]      = useState(() => loadDB());
  const [dbReady, setDbReady] = useState(false);
  // Ref mirrors dbReady so updateDB can read it synchronously inside setDb callback
  const dbReadyRef = useRef(false);
  const dbRef      = useRef(db);          // always-current copy for updateDB
  const [syncError, setSyncError] = useState("");

  function applyFresh(fresh) { dbRef.current = fresh; setDb(fresh); }

  function pushToFirestore(data) {
    saveDB(data).then((r) => setSyncError(r.ok ? "" : r.message));
  }

  // When Firebase reports a signed-in user, pull fresh data from Firestore
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) { setDbReady(true); return; }

      const uid = isTeacherEmail(user.email)
        ? localStorage.getItem("schoolUid")   // teachers use admin's UID
        : user.uid;

      if (uid) {
        localStorage.setItem("schoolUid", uid);
        const fresh = await syncFromFirestore(uid);
        if (fresh) applyFresh(fresh);
      }
      dbReadyRef.current = true;
      setDbReady(true);
    });
    return () => unsub();
  }, []);

  // Re-sync when the tab regains focus
  useEffect(() => {
    const handleFocus = () => {
      const uid = localStorage.getItem("schoolUid");
      if (!uid) { applyFresh(loadDB()); return; }
      // Unsynced local edits: retry the upload instead of re-downloading
      if (hasPendingWrite()) { pushToFirestore(loadDB()); return; }
      syncFromFirestore(uid).then((fresh) => { if (fresh) applyFresh(fresh); });
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, []);

  // ── Offline resilience: when connection returns, push localStorage → Firestore ──
  useEffect(() => {
    function handleOnline() {
      const uid = localStorage.getItem("schoolUid");
      if (!uid || !dbReadyRef.current) return;
      // Only push to Firestore after initial sync is confirmed complete
      // to prevent stale localStorage from overwriting good Firestore data
      const local = loadDB();
      if (local) {
        pushToFirestore(local);
        applyFresh(local);
      }
    }
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, []);

  // Track online/offline state so UI can show sync status
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on  = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener("online",  on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  const updateDB = useCallback((fn) => {
    // Build the next state outside React's updater so the write happens once
    const next = fn(JSON.parse(JSON.stringify(dbRef.current)));
    dbRef.current = next;
    setDb(next);

    if (!dbReadyRef.current) {
      // Firestore sync not finished yet: keep locally, do not upload stale data
      const uid = localStorage.getItem("schoolUid");
      if (uid) localStorage.setItem("eduResultDB_v3_" + uid, JSON.stringify(next));
      return;
    }
    pushToFirestore(next);
  }, []);

  return (
    <DBContext.Provider value={{ db, setDb, updateDB, dbReady, isOnline, syncError }}>
      {children}
    </DBContext.Provider>
  );
}

export function useDB() {
  const ctx = useContext(DBContext);
  if (!ctx) throw new Error("useDB must be used inside DBProvider");
  return ctx;
}
