import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import {
  loadDB, cacheDB, subscribeSchoolData, getOpsQueue, setFullDocProvider,
} from "../utils/db";
import { diffDocs, deepEqual } from "../utils/docDiff";
import { isTeacherEmail } from "../utils/firebaseAuth";

// --- DB Context --------------------------------------------------------------
// Live copy of the school's data, shared by every screen.
//
//  * Receiving: a live Firestore listener delivers other people's changes
//    (a teacher's scores, another admin's edits) within a second or two.
//  * Sending:   updateDB() works out exactly which fields changed and queues
//    only those. They are stored on the device first and removed from the
//    queue only after the server confirms them, so nothing is lost if the
//    upload fails or the app is closed. Because only changed fields are sent,
//    a device holding an older copy cannot wipe out someone else's work.

const DBContext = createContext(null);

export function DBProvider({ children }) {
  const [db,        setDbState] = useState(() => loadDB());
  const [dbReady,   setDbReady] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [isOnline,  setIsOnline] = useState(() => navigator.onLine);

  const dbRef         = useRef(db);     // always-current copy
  const uidRef        = useRef(null);   // school whose data is loaded
  const serverSeenRef = useRef(false);  // true once the first server copy arrived

  useEffect(() => { setFullDocProvider(() => dbRef.current); }, []);

  // Show a new copy of the data (skips identical copies to avoid needless redraws)
  const show = useCallback((next) => {
    if (deepEqual(dbRef.current, next)) return;
    dbRef.current = next;
    setDbState(next);
    cacheDB(next);
  }, []);

  // Send queued changes. Not allowed before the first server copy has arrived.
  const flush = useCallback(async () => {
    const uid = uidRef.current;
    if (!uid || !serverSeenRef.current) return;
    const res = await getOpsQueue(uid).flush();
    setSyncError(res.ok ? "" : res.message);
  }, []);

  // Sign-in: pick the school, start the live listener
  useEffect(() => {
    let unsubSnap = null;
    let readyTimer = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubSnap) { unsubSnap(); unsubSnap = null; }
      clearTimeout(readyTimer);
      serverSeenRef.current = false;
      uidRef.current = null;

      if (!user) { setDbReady(true); return; }

      const uid = isTeacherEmail(user.email)
        ? localStorage.getItem("schoolUid")   // teachers use the school's UID
        : user.uid;
      if (!uid) { setDbReady(true); return; }

      localStorage.setItem("schoolUid", uid);
      uidRef.current = uid;

      // Open instantly from this device's copy; fresh data replaces it below
      show(loadDB());

      // If the network is down, do not keep the app waiting
      readyTimer = setTimeout(() => setDbReady(true), 4000);

      unsubSnap = subscribeSchoolData(
        uid,
        (view) => {
          if (view) show(view);
          serverSeenRef.current = true;
          clearTimeout(readyTimer);
          setDbReady(true);
          flush(); // send anything saved while offline or still starting up
        },
        (err) => {
          console.warn("Live updates stopped:", err.message);
          setSyncError("Live updates stopped: " + err.message);
          setDbReady(true);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubSnap) unsubSnap();
      clearTimeout(readyTimer);
    };
  }, [show, flush]);

  // Retry unsent changes when the app is reopened or the connection returns
  useEffect(() => {
    const retry = () => flush();
    const goOnline  = () => { setIsOnline(true); flush(); };
    const goOffline = () => setIsOnline(false);
    window.addEventListener("focus", retry);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("focus", retry);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [flush]);

  // Change data: fn receives a copy and edits it; only the differences are sent
  const updateDB = useCallback((fn) => {
    const prev = dbRef.current;
    const next = fn(JSON.parse(JSON.stringify(prev)));
    const ops  = diffDocs(prev, next);
    if (ops.length === 0) return;

    dbRef.current = next;
    setDbState(next);
    cacheDB(next);

    const uid = uidRef.current || localStorage.getItem("schoolUid");
    if (!uid) return; // no school selected: keep on this device only
    getOpsQueue(uid).enqueue(ops);
    flush();
  }, [flush]);

  const setDb = useCallback((next) => { dbRef.current = next; setDbState(next); }, []);

  return (
    <DBContext.Provider value={{ db, setDb, updateDB, dbReady, isOnline, syncError }}>
      {children}
    </DBContext.Provider>
  );
}

export function useDB() {
  const ctx = useContext(DBContext);
  if (!ctx) throw new Error("useDB must be used inside <DBProvider>");
  return ctx;
}
