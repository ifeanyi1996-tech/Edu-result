import React, { useState, useRef } from "react";
import { useDB } from "../../context/DBContext";
import { useSchool } from "../../context/SchoolContext";
import { compressImage } from "../../utils/imageUtils";
import { getClasses, rankStudents, getGrade, getSection, getSubjectsForClass, getTeacherSubjectIds } from "../../utils/grades";
import { usePlan } from "../../utils/usePlan";
import FeesModal from "../../components/admin/FeesModal";
import { isOwing, owedAmount, formatNaira, feeSummary, feesPrintHtml } from "../../utils/fees";
import { promotionLabel } from "../../utils/promotion";
import TermFeesModal from "../../components/admin/TermFeesModal";
import PaywallScreen from "../../components/common/PaywallScreen";
import PlanBanner from "../../components/common/PlanBanner";
import StatsRow from "../../components/admin/StatsRow";
import AdminTabs from "../../components/admin/AdminTabs";
import ClassResultsTable from "../../components/admin/ClassResultsTable";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import Modal from "../../components/common/Modal";
import Input from "../../components/common/Input";
import { archiveCurrentTerm, fetchArchivedTerms, buildResetDB, getNextClass } from "../../utils/db";
import SelectField from "../../components/common/SelectField";
import styles from "./AdminPage.module.css";

const BEHAVIOUR_ROWS = [
  "Punctuality","Attendance in Class","Attentiveness in Class",
  "Carrying out assignments","Participation in Sch. Activities",
  "Neatness","Honesty","Relationship with others",
  "Helping Others","Self Control","Games, Sports",
  "Handling of Tools, Lab & Workshop",
];
const GRADES_OPTS = ["A","B","C","D","E"];

export default function AdminPage({ toast, school = {} }) {
  const { db, updateDB, section, switchSection, switching, dbScope } = useDB();
  const [activeTab, setActiveTab] = useState("students");
  const [classFilter, setClassFilter] = useState("");
  const [resultFilter, setResultFilter] = useState("");

  // Modals
  const [studentModal, setStudentModal] = useState(false);
  const [teacherModal, setTeacherModal] = useState(false);
  const [subjectModal, setSubjectModal] = useState(false);
  const [editSubjectModal, setEditSubjectModal] = useState(null); // subject object being edited
  const [enrollModal,      setEnrollModal]      = useState(null); // subject being enrolled
  const [dragIdx,          setDragIdx]          = useState(null);
  const [attendanceModal,  setAttendanceModal]  = useState(false);
  const [schoolDaysDraft,  setSchoolDaysDraft]  = useState(0);
  const [attendanceDraft,  setAttendanceDraft]  = useState({}); // { studentId: days }
  const [promotionModal,   setPromotionModal]   = useState(false);
  const [gradeModal,       setGradeModal]       = useState(false);
  const [gradeDraft,       setGradeDraft]       = useState([]);
  const [editTeacherModal, setEditTeacherModal] = useState(null); // teacher object being edited
  const [editStudentModal, setEditStudentModal] = useState(null); // student object
  const [affectiveModal, setAffectiveModal] = useState(null);     // student object
  const [feesModal,      setFeesModal]      = useState(null);     // student object
  const [termFeesModal,  setTermFeesModal]  = useState(false);    // next-term fees by class
  const [rolesModal, setRolesModal] = useState(false);

  // End-of-term archive state
  const [archiveModal,    setArchiveModal]    = useState(false);
  const [archiveStep,     setArchiveStep]     = useState(1); // 1=confirm 2=success
  const [archiveLabel,    setArchiveLabel]    = useState("");
  const [archiveBusy,     setArchiveBusy]     = useState(false);
  const [nextTermModal,   setNextTermModal]   = useState(false);
  const [nextTermDraft,   setNextTermDraft]   = useState("");
  const [archiveErr,      setArchiveErr]      = useState("");
  const [pastTerms,       setPastTerms]       = useState([]);
  const [pastTermsLoaded, setPastTermsLoaded] = useState(false);
  const [viewingTerm,     setViewingTerm]     = useState(null);

  // New item forms
  const [newStudent, setNewStudent] = useState({ name: "", class: "", stream: "" });
  const [newTeacher, setNewTeacher] = useState({ name: "", subjects: [] });
  const [newSubject, setNewSubject] = useState("");
  const [newSubjectSection, setNewSubjectSection] = useState("JSS");
  const [newSubjectStreams, setNewSubjectStreams] = useState([]); // [] = all streams

  // Edit student info form
  const [editInfo,        setEditInfo]        = useState({ name: "", admNo: "", sex: "", passport: "", stream: "" });
  const [editStudentName, setEditStudentName] = useState(false); // separate quick-rename modal

  // Affective draft
  const [affDraft, setAffDraft] = useState({});

  // Roles draft
  const [rolesDraft, setRolesDraft] = useState({ formMaster: "", houseMistress: "", principal: "", formMasters: {} });

  const { isGated, status: planStatus, hasPrimary, hasSecondary } = usePlan();
  const [paywallAction, setPaywallAction] = useState(null); // which action triggered paywall

  // Gate helper: if isGated, show paywall instead of running action
  function gated(actionName, fn) {
    if (isGated) { setPaywallAction(actionName); return; }
    fn();
  }

  const classes = getClasses(db.students);

  // Current term helpers
  const TERM_NAMES   = ["First Term", "Second Term", "Third Term"];
  const currentTerm  = db.currentTerm || { term: 1, year: "2025/2026" };
  const termLabel    = `${TERM_NAMES[currentTerm.term - 1]} ${currentTerm.year}`;
  const isThirdTerm  = currentTerm.term === 3;

  // ── Add / Delete helpers ────────────────────────────────────────────
  function addStudent() {
    const name = newStudent.name.trim();
    const cls  = newStudent.class.trim();
    if (!name) return toast("Student name is required.", "error");
    if (!cls)  return toast("Class is required.", "error");
    if (db.students.some((s) => s.name.toLowerCase() === name.toLowerCase()))
      return toast(`⚠️ Student "${name}" already exists!`, "error");
    const stream = (newStudent.stream || "").trim();
    updateDB((d) => { const id = Date.now().toString(); d.students.push({ id, name, class: cls, stream }); d.scores[id] = {}; return d; });
    setNewStudent({ name: "", class: "", stream: "" });
    setStudentModal(false);
    toast(`✅ Student "${name}" added.`);
  }

  function generateUniquePin() {
    const usedPins = new Set(db.teachers.map((t) => t.pin));
    let pin;
    let attempts = 0;
    do {
      // 6-digit PIN: 100000–999999
      pin = String(Math.floor(100000 + Math.random() * 900000));
      attempts++;
    } while (usedPins.has(pin) && attempts < 1000);
    return pin;
  }

  function addTeacher() {
    const name = newTeacher.name.trim();
    if (!name) return toast("Teacher name is required.", "error");
    if (!newTeacher.subjects || newTeacher.subjects.length === 0)
      return toast("Please assign at least one subject.", "error");
    if (db.teachers.some((t) => t.name.toLowerCase() === name.toLowerCase()))
      return toast(`⚠️ Teacher "${name}" already exists!`, "error");
    const pin = generateUniquePin();
    updateDB((d) => { d.teachers.push({ id: Date.now().toString(), name, subjects: newTeacher.subjects, pin }); return d; });
    setNewTeacher({ name: "", subjects: [] });
    setTeacherModal(false);
    toast(`✅ Teacher "${name}" added. Login PIN: ${pin}`);
  }

  function addSubject() {
    const name = newSubject.trim();
    if (!name) return toast("Subject name is required.", "error");
    if (db.subjects.some((s) => s.name.toLowerCase() === name.toLowerCase()))
      return toast(`⚠️ Subject "${name}" already exists!`, "error");
    const streams = newSubjectSection === "SSS" ? [...newSubjectStreams] : [];
    updateDB((d) => { d.subjects.push({ id: Date.now().toString(), name, section: newSubjectSection, streams }); return d; });
    setNewSubject(""); setSubjectModal(false);
    toast(`✅ Subject "${name}" (${newSubjectSection}) added.`);
  }

  function deleteStudent(id) {
    if (!window.confirm("Delete this student and all their scores?")) return;
    updateDB((d) => { d.students = d.students.filter((s) => s.id !== id); delete d.scores[id]; return d; });
    toast("Student removed.", "info");
  }
  function openEditSubject(subject) {
    setNewSubject(subject.name);
    setNewSubjectSection(subject.section || "both");
    setNewSubjectStreams(Array.isArray(subject.streams) ? subject.streams : []);
    setEditSubjectModal(subject);
  }
  function saveEditSubject() {
    const name = newSubject.trim();
    if (!name) return toast("Subject name is required.", "error");
    const streams = newSubjectSection === "SSS" ? [...newSubjectStreams] : [];
    updateDB((d) => {
      const idx = d.subjects.findIndex((s) => s.id === editSubjectModal.id);
      if (idx !== -1) d.subjects[idx] = { ...d.subjects[idx], name, section: newSubjectSection, streams };
      return d;
    });
    setEditSubjectModal(null);
    setNewSubject(""); setNewSubjectSection("JSS"); setNewSubjectStreams([]);
    toast("✅ Subject updated.");
  }

  function openEditTeacher(teacher) {
    setNewTeacher({ name: teacher.name, subjects: getTeacherSubjectIds(teacher), pin: teacher.pin || "" });
    setEditTeacherModal(teacher);
  }
  async function saveEditTeacher() {
    const name   = newTeacher.name.trim();
    const newPin = (newTeacher.pin || "").trim();
    if (!name) return toast("Teacher name is required.", "error");

    const oldPin     = editTeacherModal.pin || "";
    const pinChanged = newPin && newPin !== String(oldPin);

    updateDB((d) => {
      const idx = d.teachers.findIndex((t) => t.id === editTeacherModal.id);
      if (idx !== -1) {
        d.teachers[idx] = {
          ...d.teachers[idx],
          name,
          subjects: newTeacher.subjects || [],
          ...(newPin ? { pin: newPin } : {}),
        };
      }
      return d;
    });

    if (pinChanged) {
      toast("🔄 Updating PIN in Firebase Auth…");
      if (!result.ok) {
        toast("PIN saved. If teacher can't log in, delete their account in Firebase Console → Authentication and have them log in again.", "error");
      } else {
        toast("✅ Teacher and PIN updated successfully.");
      }
    } else {
      toast("✅ Teacher updated.");
    }

    setEditTeacherModal(null);
    setNewTeacher({ name: "", subjects: [] });
  }

  function deleteTeacher(id) {
    if (!window.confirm("Delete this teacher?")) return;
    updateDB((d) => { d.teachers = d.teachers.filter((t) => t.id !== id); return d; });
    toast("Teacher removed.", "info");
  }
  function deleteSubject(id) {
    if (!window.confirm("Delete this subject? All scores for it will be removed.")) return;
    updateDB((d) => { d.subjects = d.subjects.filter((s) => s.id !== id); Object.keys(d.scores).forEach((sid) => delete d.scores[sid][id]); return d; });
    toast("Subject removed.", "info");
  }
  // ── End of term: archive then reset ────────────────────────────────────
  async function handleArchiveAndReset() {
    if (!archiveLabel.trim()) { setArchiveErr("Please enter a term name."); return; }
    setArchiveBusy(true); setArchiveErr("");
    const scope  = dbScope || null;
    const result = scope
      ? await scope.archive(db, archiveLabel)
      : await archiveCurrentTerm(db, archiveLabel);
    if (!result.ok) { setArchiveErr(result.message); setArchiveBusy(false); return; }
    updateDB(() => buildResetDB(db));
    setArchiveBusy(false);
    setArchiveStep(2);
    setPastTermsLoaded(false);
  }

  async function loadPastTerms() {
    if (pastTermsLoaded) return;
    const terms = dbScope ? await dbScope.fetchArchived() : await fetchArchivedTerms();
    setPastTerms(terms);
    setPastTermsLoaded(true);
  }

  function toggleLock() {
    if (!db.locked) {
      // LOCKING: generate passcodes for students with no ADM NO.
      updateDB((d) => {
        d.locked = true;
        if (!d.passCodes) d.passCodes = {};
        (d.students || []).forEach((s) => {
          const info = (d.studentInfo || {})[s.id] || {};
          if (!info.admNo && !d.passCodes[s.id]) {
            // 6-char alphanumeric passcode, e.g. "A3K9PQ"
            d.passCodes[s.id] = Math.random().toString(36).substring(2, 8).toUpperCase();
          }
        });
        return d;
      });
      toast("🔒 Results locked! Passcodes generated for students without ADM NO.");
    } else {
      updateDB((d) => { d.locked = false; return d; });
      toast("🔓 Results unlocked.");
    }
  }

  // ── Edit student info ───────────────────────────────────────────────
  function openEditStudent(student) {
    const info = (db.studentInfo || {})[student.id] || {};
    setEditInfo({ name: student.name || "", admNo: info.admNo || "", sex: info.sex || "", passport: info.passport || "", stream: student.stream || "" });
    setEditStudentModal(student);
  }
  function saveStudentInfo() {
    updateDB((d) => {
      if (!d.studentInfo) d.studentInfo = {};
      d.studentInfo[editStudentModal.id] = { admNo: editInfo.admNo, sex: editInfo.sex, passport: editInfo.passport || "" };
      const stuIdx = d.students.findIndex((s) => s.id === editStudentModal.id);
      if (stuIdx !== -1) {
        if (editInfo.name.trim()) d.students[stuIdx].name = editInfo.name.trim();
        d.students[stuIdx].stream = editInfo.stream || "";
      }
      return d;
    });
    setEditStudentModal(null);
    toast("✅ Student info saved.");
  }

  // ── Affective ratings ───────────────────────────────────────────────
  function openAffective(student) {
    const existing = (db.affective || {})[student.id] || {};
    setAffDraft({ ...existing });
    setAffectiveModal(student);
  }
  function saveAffective() {
    updateDB((d) => {
      if (!d.affective) d.affective = {};
      d.affective[affectiveModal.id] = { ...affDraft };
      return d;
    });
    setAffectiveModal(null);
    toast("✅ Ratings saved.");
  }

  // ── Roles ───────────────────────────────────────────────────────────
  function openRoles() {
    setRolesDraft({ ...db.roles });
    setRolesModal(true);
  }
  function saveRoles() {
    updateDB((d) => { d.roles = { ...rolesDraft }; return d; });
    setRolesModal(false);
    toast("✅ Role assignments saved.");
  }

  // ── Print ───────────────────────────────────────────────────────────
  function printResults(sourceDB) {
    // sourceDB is passed when printing a past term — falls back to live db
    const pdb = sourceDB || db;
    const pClasses = getClasses(pdb.students || []);
    if (!pClasses.length) return toast("No students to print.", "error");

    // School profile from Firestore (passed in via props)
    const schoolName    = school.schoolName    || "School Name";
    const schoolAddress = school.address       || "";
    const schoolLogo    = school.logo          || ""; // base64 dataURL or ""
    const principalName = school.principalName || "";

    // Compute termLabel from the source DB (past term has different term)
    // Use the archived termLabel if present; fall back to computing from currentTerm
    const _termNames  = ["First Term", "Second Term", "Third Term"];
    const _ct         = pdb.currentTerm || { term:1, year:"2025/2026" };
    const printTermLabel = pdb.termLabel
      || `${_termNames[(_ct.term||1) - 1]} ${_ct.year}`;

    const classRankings = {};
    pClasses.forEach((cls) => {
      // Rank by average (total ÷ number of scored subjects) so missing entries don't distort rank
      const classStudents = pdb.students.filter((s) => s.class === cls);
      const ranked = classStudents.map((s) => {
        const clsSubjects = getSubjectsForClass(pdb.subjects, cls, s.stream);
        const scored = clsSubjects.filter((sub) => (pdb.scores[s.id] || {})[sub.id]?.t1 !== undefined);
        const total  = scored.reduce((sum, sub) => {
          const sc = (pdb.scores[s.id] || {})[sub.id] || {};
          return sum + (Number(sc.t1)||0) + (Number(sc.t2)||0) + (Number(sc.exam)||0);
        }, 0);
        const avg = scored.length > 0 ? total / scored.length : 0;
        return { ...s, total, avg };
      }).sort((a, b) => b.avg - a.avg)
        .map((s, i, arr) => ({
          ...s,
          // Tie-aware: count how many students ranked strictly above this one
          pos: arr.filter((x) => x.avg > s.avg).length + 1
        }));
      classRankings[cls] = ranked;
    });

    const css = `
      @page { size: A4 portrait; margin: 8mm 10mm; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: Arial, sans-serif; font-size: 12px; color: #000; background: #fff; }
      .page { width: 100%; page-break-after: always; }
      .page:last-child { page-break-after: avoid; }

      /* ── Header: logo | school info | passport ── */
      .header { display: flex; align-items: center; justify-content: space-between; padding-bottom: 6px; border-bottom: 3px double #000; margin-bottom: 4px; }
      .header-logo { width: 72px; height: 72px; flex-shrink: 0; }
      .header-logo img { width: 72px; height: 72px; object-fit: contain; }
      .header-logo-placeholder { width: 72px; height: 72px; border: 2px solid #000; display: flex; align-items: center; justify-content: center; font-size: 8px; font-weight: bold; text-align: center; padding: 4px; line-height: 1.2; }
      .header-center { flex: 1; text-align: center; padding: 0 10px; }
      .header-center h1 { font-size: 18px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px; line-height: 1.2; }
      .header-center .addr { font-size: 11px; margin-top: 3px; }
      .header-passport { width: 72px; height: 85px; flex-shrink: 0; border: 1.5px solid #000; display: flex; align-items: center; justify-content: center; font-size: 8px; color: #555; text-align: center; overflow: hidden; }
      .header-passport img { width: 100%; height: 100%; object-fit: cover; display: block; }

      /* ── Report title ── */
      .report-title { text-align: center; font-size: 13px; font-weight: bold; text-decoration: underline; text-transform: uppercase; margin: 5px 0 4px; letter-spacing: 0.5px; }

      /* ── Student info rows ── */
      .info-table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 3px; }
      .info-table td { border: 1px solid #000; padding: 2px 5px; }
      .info-label { font-weight: bold; white-space: nowrap; }
      .info-val { border-bottom: 1px solid #000; display: inline-block; min-width: 80px; }

      /* ── Cognitive domain ── */
      .section-bar { background: #000; color: #fff; text-align: center; font-weight: bold; font-size: 12px; padding: 2px 4px; text-transform: uppercase; letter-spacing: 1px; margin: 4px 0 0; }
      .cog-table { width: 100%; border-collapse: collapse; font-size: 11px; }
      .cog-table th, .cog-table td { border: 1px solid #000; padding: 1.5px 3px; text-align: center; vertical-align: middle; }
      .cog-table thead th { background: #c8c8c8; font-weight: bold; font-size: 10.5px; }
      .cog-table .subj { text-align: left; width: 22%; }
      .cog-table tbody tr { height: 15px; }
      .cog-table .total-row td { font-weight: bold; background: #e8e8e8; }

      /* ── Bottom split ── */
      .bottom { display: flex; gap: 6px; margin-top: 5px; align-items: flex-start; }
      .bottom-left { flex: 1.7; }
      .bottom-right { width: 210px; flex-shrink: 0; }

      /* ── Comments ── */
      .avg-row { font-size: 11px; font-weight: bold; margin-bottom: 6px; display: flex; gap: 4px; align-items: flex-end; }
      .avg-line { flex: 1; border-bottom: 1px solid #000; }
      .comment-block { margin-bottom: 10px; font-size: 11px; }
      .comment-block .clabel { font-weight: bold; margin-bottom: 3px; display: block; }
      .comment-block .ctext { border-bottom: 1px solid #000; min-height: 32px; font-size: 11px; padding: 2px 0 18px 0; line-height: 1.6; }
      .comment-block .cline { border-bottom: 1px solid #000; height: 20px; margin-top: 4px; }
      .sig-row { text-align: right; font-size: 10px; margin-top: 6px; }
      .sig-line { display: inline-block; border-bottom: 1px solid #000; width: 90px; margin-left: 4px; }
      .promoted { margin-top: 7px; font-size: 11px; font-weight: bold; border-top: 1px solid #000; padding-top: 3px; }

      /* ── Affective ── */
      .aff-title { background: #000; color: #fff; text-align: center; font-weight: bold; font-size: 10px; padding: 2px; text-transform: uppercase; letter-spacing: 0.3px; }
      .aff-table { width: 100%; border-collapse: collapse; font-size: 10px; }
      .aff-table th, .aff-table td { border: 1px solid #000; padding: 1.5px 2px; text-align: center; vertical-align: middle; }
      .aff-table .arow { text-align: left; font-size: 10px; }
      .aff-table thead th { background: #c8c8c8; font-weight: bold; font-size: 10px; }
      .aff-table tbody tr { height: 13px; }
      .aff-key { font-size: 9.5px; margin-top: 3px; line-height: 1.6; }

      /* ── Principal sig ── */
      .prin-sig { text-align: right; margin-top: 8px; font-size: 11px; border-top: 1px solid #000; padding-top: 4px; }

      /* ── Teacher initials img ── */
      .sig-img { height: 24px; max-width: 70px; object-fit: contain; display: block; margin: auto; }
    `;

    let pages = "";

    pdb.students.forEach((student) => {
      const cls = student.class;
      const ranked = classRankings[cls] || [];
      // Ordinal helper
      const ordinal = (n) => { const s=["th","st","nd","rd"], v=n%100; return n+(s[(v-20)%10]||s[v]||s[0]); };
      // Staff role → teacher id lookup
      const roles = pdb.roles || {};
      const fmId  = (roles.formMasters || {})[cls] || roles.formMaster || "";
      const hmId  = roles.houseMistress || "";
      const prinId= roles.principal || "";
      const sigs  = pdb.teacherSignatures || {};
      const fmSig  = fmId   ? (sigs[fmId]   || "") : "";
      const hmSig  = hmId   ? (sigs[hmId]   || "") : "";
      const prinSig= prinId ? (sigs[prinId] || "") : "";
      const studentRank = ranked.find((r) => r.id === student.id);
      const position = studentRank ? ordinal(studentRank.pos) : "—";
      const totalStudents = ranked.length;
      const info = (pdb.studentInfo || {})[student.id] || {};
      // Fall back to live db.staffComments if archive has none
      // (happens when End of Term was clicked before comments were entered)
      const _archivedComments = pdb.staffComments || {};
      const _liveComments     = db.staffComments   || {};
      const _comments = Object.keys(_archivedComments).length > 0
        ? _archivedComments : _liveComments;
      const staffC = _comments[student.id] || {};
      const affData = (pdb.affective || {})[student.id] || {};

      let subjectRows = "";
      let grandTotal = 0;

      // Build teacher signature lookup: subjectId → signature data URL
      const printTeacherSig = {};
      (pdb.teachers || []).forEach((t) => {
        const ids = Array.isArray(t.subjects) ? t.subjects : (t.subject ? [t.subject] : []);
        const sig = (pdb.teacherSignatures || {})[t.id];
        if (sig) ids.forEach((id) => { printTeacherSig[id] = sig; });
      });
      const gradeConfig = pdb.gradeConfig || [];

      const studentSubjects = getSubjectsForClass(pdb.subjects, student.class, student.stream);
      studentSubjects.forEach((sub) => {
        const sc = (pdb.scores[student.id] || {})[sub.id] || {};
        const t1   = sc.t1   !== undefined ? Number(sc.t1)   : "";
        const t2   = sc.t2   !== undefined ? Number(sc.t2)   : "";
        const exam = sc.exam !== undefined ? Number(sc.exam) : "";
        const total = (Number(t1) || 0) + (Number(t2) || 0) + (Number(exam) || 0);
        const hasScore = sc.t1 !== undefined;
        if (hasScore) grandTotal += total;
        const gradeObj = hasScore ? getGrade(total, gradeConfig) : null;
        const grade    = gradeObj ? gradeObj.letter : "";
        const interpretation = gradeObj ? (gradeObj.label || "") : "";
        const teacherSig = printTeacherSig[sub.id];
        const sigImg = teacherSig ? `<img src="${teacherSig}" class="sig-img" alt="sig" style="height:20px;max-width:60px;object-fit:contain"/>` : "";

        subjectRows += `<tr>
          <td class="subj">${sub.name}</td>
          <td>${t1 !== "" ? t1 : ""}</td>
          <td>${t2 !== "" ? t2 : ""}</td>
          <td>${exam !== "" ? exam : ""}</td>
          <td>${hasScore ? total : ""}</td>
          <td>${grade}</td>
          <td style="font-size:11px;text-align:left;padding:2px 4px">${interpretation}</td>
          <td>${sigImg}</td>
        </tr>`;
      });

      const scoredSubjects = studentSubjects.filter((sub) => (pdb.scores[student.id] || {})[sub.id]?.t1 !== undefined).length;
      const maxPossible = scoredSubjects * 100;
      const avgPct = maxPossible > 0 ? ((grandTotal / maxPossible) * 100).toFixed(1) : "";

      const affRows = BEHAVIOUR_ROWS.map((b) => {
        const rating = affData[b] || "";
        const cells = GRADES_OPTS.map((g) =>
          `<td style="${rating === g ? ['text-align:center','font-size:13px','font-weight:bold'].join(';') : ''}">${rating === g ? '\u2713' : ''}</td>`
        ).join("");
        return `<tr><td class="act-col">${b}</td>${cells}</tr>`;
      }).join("");

      const passportSrc = info.passport || "";

      pages += `<div class="page">

        <!-- ══ HEADER ══ -->
        <div class="header">
          <div class="header-logo">
            ${schoolLogo
              ? `<img src="${schoolLogo}" alt="logo" style="width:72px;height:72px;object-fit:contain;"/>`
              : `<div class="header-logo-placeholder">${schoolName.substring(0,12)}</div>`}
          </div>
          <div class="header-center">
            <h1>${schoolName.toUpperCase()}</h1>
            <div class="addr">${schoolAddress}</div>
          </div>
          <div class="header-passport">
            ${passportSrc
              ? `<img src="${passportSrc}" alt="passport"/>`
              : `Passport<br/>Photo`}
          </div>
        </div>

        <!-- ══ TITLE ══ -->
        <div class="report-title">J.S.S Students Termly Report Sheet</div>

        <!-- ══ STUDENT INFO ══ -->
        <table class="info-table">
          <tr>
            <td style="width:40%"><span class="info-label">Name: </span><span class="info-val">${student.name}</span></td>
            <td style="width:20%"><span class="info-label">Adm. No.: </span><span class="info-val">${info.admNo || ""}</span></td>
            <td style="width:20%"><span class="info-label">Class: </span><span class="info-val">${cls}</span></td>
            <td style="width:20%"><span class="info-label">Sex: </span><span class="info-val">${info.sex || ""}</span></td>
          </tr>
          <tr>
            <td><span class="info-label">Form Position this Term: </span><span class="info-val">${position}</span></td>
            <td><span class="info-label">Out of: </span><span class="info-val">${totalStudents}</span></td>
            <td colspan="2"><span class="info-label">Term: </span><span class="info-val">${printTermLabel}</span></td>
          </tr>
          ${(() => { const sd = pdb.schoolDays || 0; const dp = (pdb.attendance||{})[student.id]; if (!sd && dp === undefined) return ""; return `<tr><td><span class="info-label">Days Opened: </span><span class="info-val">${sd||"—"}</span></td><td><span class="info-label">Days Present: </span><span class="info-val">${dp !== undefined ? dp : "—"}</span></td><td colspan="2"><span class="info-label">Days Absent: </span><span class="info-val">${dp !== undefined && sd ? sd - dp : "—"}</span></td></tr>`; })()}
        </table>

        <!-- ══ COGNITIVE DOMAIN ══ -->
        <div class="section-bar">Cognitive Domain</div>
        <table class="cog-table">
          <thead>
            <tr>
              <th class="subj" rowspan="2">SUBJECTS</th>
              <th style="width:6%">1st<br/>C.A.</th>
              <th style="width:6%">2nd<br/>C.A.</th>
              <th style="width:9%">EXAM<br/>MARKS</th>
              <th style="width:9%">TOTAL<br/>100%</th>
              <th style="width:6%">GRADE</th>
              <th style="width:22%">TEACHER'S COMMENT</th>
              <th style="width:8%">TEACHER'S<br/>INITIALS</th>
            </tr>
          </thead>
          <tbody>
            ${subjectRows}
            <tr class="total-row">
              <td class="subj"><strong>TOTAL MARKS</strong></td>
              <td></td><td></td><td></td>
              <td><strong>${grandTotal || ""}</strong></td>
              <td></td><td></td><td></td>
            </tr>
          </tbody>
        </table>

        <!-- ══ BOTTOM ══ -->
        <div class="bottom">
          <!-- Left: comments -->
          <div class="bottom-left">
            <div class="avg-row">Average Percentage: <span class="avg-line"></span><strong>${avgPct ? avgPct + "%" : ""}</strong></div>

            <div class="comment-block">
              <div class="clabel">Form master's Comment(s):</div>
              <div class="ctext">${staffC.formMaster || ""}</div>
              <div class="cline"></div>
              <div class="sig-row">Signature: <span style="display:inline-block;position:relative;width:110px;border-bottom:1px solid #000;vertical-align:bottom;margin-left:4px">${fmSig ? `<img src="${fmSig}" style="height:22px;max-width:108px;object-fit:contain;position:absolute;bottom:1px;left:0" alt="sig"/>` : ""}</span></div>
            </div>

            <div class="comment-block">
              <div class="clabel">House Mistress Comments (s):</div>
              <div class="ctext">${staffC.houseMistress || ""}</div>
              <div class="cline"></div>
              <div class="sig-row">Signature: <span style="display:inline-block;position:relative;width:110px;border-bottom:1px solid #000;vertical-align:bottom;margin-left:4px">${hmSig ? `<img src="${hmSig}" style="height:22px;max-width:108px;object-fit:contain;position:absolute;bottom:1px;left:0" alt="sig"/>` : ""}</span></div>
            </div>

            <div class="comment-block">
              <div class="clabel">Principal's Comment(s):</div>
              <div class="ctext">${staffC.principal || ""}</div>
              <div class="cline"></div>
              <div class="sig-row">Signature: <span style="display:inline-block;position:relative;width:110px;border-bottom:1px solid #000;vertical-align:bottom;margin-left:4px">${prinSig ? `<img src="${prinSig}" style="height:22px;max-width:108px;object-fit:contain;position:absolute;bottom:1px;left:0" alt="sig"/>` : ""}</span></div>
            </div>

            <div class="promoted">Promoted/Not Promoted: <strong>${(() => { return promotionLabel(pdb, student.id) || "—"; })()}</strong></div>
          </div>

          <!-- Right: affective -->
          <div class="bottom-right">
            <div class="aff-title">Affective &amp; Psychomotor Domains Ratings</div>
            <table class="aff-table">
              <thead>
                <tr>
                  <th class="arow">BEHAVIOUR AND ACTIVITIES</th>
                  <th>A</th><th>B</th><th>C</th><th>D</th><th>E</th>
                </tr>
              </thead>
              <tbody>${affRows}</tbody>
            </table>
            <div class="aff-key">
              <b>KEY TO RATING:</b> A = Excellent &nbsp; B = Good &nbsp; C = Fair<br/>D = Poor &nbsp; E = V. Poor
            </div>
          </div>
        </div>

        ${feesPrintHtml(feeSummary(pdb, student))}
        ${pdb.nextTermDate ? `<div style="text-align:center;font-size:10px;margin:8px 0 4px;"><strong>Next Term Begins: ${pdb.nextTermDate}</strong></div>` : ""}

        <!-- ══ PRINCIPAL SIGNATURE ══ -->
        <div class="prin-sig">________________________________<br/>Principal's Signature</div>

      </div>`;
    });

    // Use a hidden iframe with srcdoc — this allows base64 images (logos, signatures)
    // to render correctly. window.open() can block them due to CSP in some browsers.
    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"/>
      <title>Report Sheets</title><style>${css}</style></head>
      <body>${pages}</body></html>`;

    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:210mm;height:297mm;border:none;";
    document.body.appendChild(iframe);
    iframe.srcdoc = html;
    iframe.onload = () => {
      setTimeout(() => {
        iframe.contentWindow.print();
        setTimeout(() => document.body.removeChild(iframe), 2000);
      }, 500);
    };
  }

  // ── Derived ─────────────────────────────────────────────────────────
  const filteredStudents = db.students.filter((s) => !classFilter || s.class === classFilter);
  const resultClasses = resultFilter ? [resultFilter] : classes;
  const roles = db.roles || { formMaster: "", houseMistress: "", principal: "" };
  const getTeacherName = (id) => db.teachers.find((t) => t.id === id)?.name || "— Not assigned —";

  return (
    <div className={styles.page}>
      {/* Page header */}
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Admin Dashboard</h1>
          <p className={styles.pageSub}>Manage students, teachers, subjects and result entry.</p>
        </div>
        <div className={styles.headerActions}>
          {/* ── Current term indicator ── */}
          <div style={{ display:"flex", alignItems:"center", gap:6, padding:"6px 14px", background:"#f0f9ff", border:"1.5px solid #7dd3fc", borderRadius:10, fontSize:13 }}>
            {/* ◀ go back one term */}
            <button
              title="Go back one term"
              onClick={() => {
                const t = db.currentTerm || { term:1, year:"2025/2026" };
                const prevYear = (() => {
                  const m = t.year.match(/(\d{4})\/(\d{4})/);
                  return m ? `${parseInt(m[1])-1}/${parseInt(m[1])}` : t.year;
                })();
                const prev = t.term > 1 ? { ...t, term: t.term-1 } : { term:3, year:prevYear };
                if (window.confirm(`Go back to ${TERM_NAMES[prev.term-1]} ${prev.year}?

This only updates the term label.`)) {
                  updateDB((d) => { d.currentTerm = prev; return d; });
                  toast(`📅 Term set back to ${TERM_NAMES[prev.term-1]} ${prev.year}`);
                }
              }}
              style={{ fontSize:13, padding:"1px 7px", borderRadius:6, border:"1px solid #7dd3fc", background:"#fff", cursor:"pointer", color:"#0369a1", lineHeight:1.6 }}
            >◀</button>
            <span style={{ fontWeight:700, color:"#0369a1" }}>📅 {termLabel}</span>
            {/* ▶ go forward one term */}
            <button
              title="Advance one term"
              onClick={() => {
                const t = db.currentTerm || { term:1, year:"2025/2026" };
                const newYear = (() => {
                  const m = t.year.match(/(\d{4})\/(\d{4})/);
                  return m ? `${parseInt(m[2])}/${parseInt(m[2])+1}` : t.year;
                })();
                const next = t.term < 3 ? { ...t, term: t.term+1 } : { term:1, year:newYear };
                if (window.confirm(`Advance to ${TERM_NAMES[next.term-1]} ${next.year}?

This only updates the term label. Use "End of Term" to archive and reset scores.`)) {
                  updateDB((d) => { d.currentTerm = next; return d; });
                  toast(`📅 Term updated to ${TERM_NAMES[next.term-1]} ${next.year}`);
                }
              }}
              style={{ fontSize:13, padding:"1px 7px", borderRadius:6, border:"1px solid #7dd3fc", background:"#fff", cursor:"pointer", color:"#0369a1", lineHeight:1.6 }}
            >▶</button>
          </div>
          {/* ── Section switcher (only shown if school has both plans) ── */}
          {hasPrimary && hasSecondary && (
            <div style={{ display:"flex", gap:0, borderRadius:9, overflow:"hidden", border:"1.5px solid rgba(255,255,255,0.2)" }}>
              {[
                { key:"secondary", label:"🏫 Secondary" },
                { key:"primary",   label:"🎒 Primary"   },
              ].map(({ key, label }) => (
                <button key={key}
                  disabled={switching}
                  onClick={() => switchSection(key)}
                  style={{
                    padding:"6px 16px", border:"none", cursor: switching ? "not-allowed" : "pointer",
                    fontFamily:"inherit", fontSize:13, fontWeight:700, transition:"all .15s",
                    background: section === key ? "#f0a500"            : "rgba(255,255,255,0.08)",
                    color:      section === key ? "#0f1f35"            : "rgba(255,255,255,0.7)",
                  }}
                >{label}</button>
              ))}
            </div>
          )}
          {switching && <span style={{ fontSize:12, color:"rgba(255,255,255,0.5)" }}>Loading…</span>}

          <Button variant="outline" onClick={() => { setNextTermDraft(db.nextTermDate||""); setNextTermModal(true); }}>📅 Next Term</Button>
<<<<<<< HEAD
          <Button variant="outline" onClick={() => setTermFeesModal(true)}>Fee Settings</Button>
=======
          <Button variant="outline" onClick={() => setTermFeesModal(true)}>Term Fees</Button>
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
          <Button variant="outline" onClick={openRoles}>👥 Assign Roles</Button>
          <Button variant="outline" onClick={() => { setGradeDraft(JSON.parse(JSON.stringify(db.gradeConfig || []))); setGradeModal(true); }}>⚙️ Grade Config</Button>
          {isThirdTerm && (
            <Button variant="gold" onClick={() => setPromotionModal(true)}>🎓 Promotions</Button>
          )}
          <Button variant={db.locked ? "emerald" : "red"} onClick={() => db.locked ? toggleLock() : gated("lock", toggleLock)}>
            {db.locked ? "🔓 Unlock Results" : "🔒 Lock Results"}
          </Button>
          <Button variant="gold" onClick={() => gated("print", printResults)}>🖨️ Print Results</Button>
          <Button variant="outline" onClick={() => gated("print", () => {
            // Export: same as print but guide user to Save as PDF
            if (window.confirm('In the print dialog that opens:\n\n1. Change the Printer to "Save as PDF"\n2. Click Save\n\nThis downloads a PDF you can print anywhere.')) {
              printResults();
            }
          })}>📥 Export PDF</Button>
          <Button
            variant="red"
            onClick={() => gated("endTerm", () => { setArchiveModal(true); setArchiveStep(1); setArchiveLabel(termLabel); setArchiveErr(""); })}
          >📦 End of Term</Button>
        </div>
      </div>

      {/* ── School ID banner — admin copies this and shares with teachers ── */}
      {(() => {
        const uid = localStorage.getItem("schoolUid");
        return uid ? (
          <div style={{
            background: "#fffbeb", border: "1.5px solid #f59e0b", borderRadius: 10,
            padding: "10px 16px", marginBottom: 8, display: "flex", alignItems: "center",
            gap: 12, flexWrap: "wrap", fontSize: 13,
          }}>
            <span style={{ fontWeight: 700, color: "#92400e" }}>📋 School ID (share with teachers):</span>
            <code style={{ background: "#fef3c7", padding: "3px 10px", borderRadius: 6, fontFamily: "monospace", fontSize: 13, letterSpacing: 1, color: "#78350f" }}>
              {uid}
            </code>
            <button
              onClick={() => { navigator.clipboard.writeText(uid); }}
              style={{ padding: "4px 12px", background: "#f59e0b", border: "none", borderRadius: 6, fontFamily: "inherit", fontWeight: 700, fontSize: 12, cursor: "pointer", color: "#fff" }}
            >Copy</button>
          {/* Universal result lookup link — shown only when results are locked */}
          {(() => {
            const uid = localStorage.getItem("schoolUid") || "";
            const lookupUrl = uid ? `${window.location.origin}${window.location.pathname}?school=${uid}&lookup=1` : "";
            if (!lookupUrl || !db.locked || isGated) return null;
            return (
              <div style={{ display:"flex", alignItems:"center", gap:8, background:"#f0fdf4", border:"2px solid #059669", borderRadius:10, padding:"10px 14px", marginTop:8 }}>
                <span style={{ fontSize:12, fontWeight:800, color:"#065f46", whiteSpace:"nowrap" }}>🔗 Parent Result Link</span>
                <span style={{ fontSize:11, color:"#064e3b", flex:1, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{lookupUrl}</span>
                <button
                  onClick={() => navigator.clipboard.writeText(lookupUrl).then(() => toast("✅ Parent link copied! Share this with parents — they enter their child's ADM NO. or passcode."))}
                  style={{ fontSize:12, padding:"5px 14px", borderRadius:7, border:"none", background:"#059669", color:"#fff", cursor:"pointer", fontWeight:700, whiteSpace:"nowrap" }}
                >📋 Copy</button>
              </div>
            );
          })()}
            <span style={{ color: "#92400e", fontSize: 12 }}>Teachers paste this on first login from a new device.</span>
          </div>
        ) : null;
      })()}

      <StatsRow students={db.students.length} teachers={db.teachers.length} subjects={db.subjects.length} classes={classes.length} />

      <PlanBanner />
      <AdminTabs active={activeTab} onChange={setActiveTab} />

      {/* ── STUDENTS TAB ── */}
      {activeTab === "students" && (
        <div className="anim-fade-up">
          <Card>
            <div className={styles.cardTopRow}>
              <span className={styles.cardTitle}>🎓 Students</span>
              <div className={styles.cardActions}>
                <select className={styles.filterSelect} value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
                  <option value="">All Classes</option>
                  {classes.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <Button size="sm" variant="sky" onClick={() => {
                  setSchoolDaysDraft(db.schoolDays || 0);
                  const draft = {};
                  db.students.forEach((s) => { draft[s.id] = (db.attendance || {})[s.id] ?? ""; });
                  setAttendanceDraft(draft);
                  setAttendanceModal(true);
                }}>📅 Attendance</Button>
                <Button size="sm" onClick={() => setStudentModal(true)}>➕ Add Student</Button>
              </div>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr><th>#</th><th>Student Name</th><th>Class</th><th>Stream</th><th>Adm No.</th><th>Sex</th><th>Term</th><th>Days Present</th><th>Access Code</th><th>Fees</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {!filteredStudents.length ? (
                    <tr><td colSpan={11} className={styles.emptyCell}>No students yet. Add one above.</td></tr>
                  ) : filteredStudents.map((s, i) => {
                    const info = (db.studentInfo || {})[s.id] || {};
                    const schoolUid = localStorage.getItem("schoolUid") || "";
                    const resultUrl = schoolUid
                      ? `${window.location.origin}${window.location.pathname}?result=${s.id}&school=${schoolUid}`
                      : null;
                    return (
                      <tr key={s.id}>
                        <td>{i + 1}</td>
                        <td className={styles.bold}>{s.name}</td>
                        <td><span className={styles.classBadge}>{s.class}</span></td>
                        <td>
                          {s.stream
                            ? <span style={{ padding:"2px 8px", borderRadius:12, fontSize:11, fontWeight:700,
                                background: s.stream==="Science"?"#dbeafe":s.stream==="Arts"?"#d1fae5":"#fef3c7",
                                color: s.stream==="Science"?"#1d4ed8":s.stream==="Arts"?"#065f46":"#92400e" }}>
                                {s.stream}
                              </span>
                            : <em className={styles.muted}>—</em>}
                        </td>
                        <td className={styles.muted}>{info.admNo || <em>—</em>}</td>
                        <td className={styles.muted}>{info.sex || <em>—</em>}</td>
                        <td className={styles.muted}>{termLabel}</td>
                        <td className={styles.muted} style={{ textAlign:"center" }}>
                          {(db.attendance || {})[s.id] !== undefined && (db.attendance || {})[s.id] !== ""
                            ? <span style={{ fontWeight:700, color:"#0f172a" }}>{(db.attendance || {})[s.id]}<span style={{ fontWeight:400, color:"#94a3b8", fontSize:11 }}>/{db.schoolDays || "?"}</span></span>
                            : <em style={{ fontSize:11 }}>—</em>}
                        </td>
                        <td>
                          {info.admNo
                            ? <span style={{ fontSize:12, color:"#065f46", fontWeight:700, background:"#d1fae5", padding:"2px 8px", borderRadius:8 }}>ADM: {info.admNo}</span>
                            : (db.passCodes || {})[s.id]
                              ? <span style={{ fontSize:13, fontFamily:"monospace", fontWeight:700, color:"#1d4ed8", background:"#dbeafe", padding:"3px 10px", borderRadius:8, letterSpacing:2, cursor:"pointer" }}
                                  title="Share this code with the parent"
                                  onClick={() => { navigator.clipboard.writeText((db.passCodes||{})[s.id]); toast(`📋 Passcode copied for ${s.name}`); }}>
                                  {(db.passCodes||{})[s.id]}
                                </span>
                              : <em style={{ fontSize:11, color:"#94a3b8" }}>Lock results to generate</em>}
                        </td>
                        <td>
                          {isOwing(db, s.id)
                            ? <button
                                title="Click to update or clear"
                                onClick={() => setFeesModal(s)}
                                style={{ fontSize:12, fontWeight:700, color:"#991b1b", background:"#fee2e2", border:"1.5px solid #fca5a5", padding:"3px 10px", borderRadius:8, cursor:"pointer", fontFamily:"inherit" }}>
                                Owing{owedAmount(db, s.id) ? " " + formatNaira(owedAmount(db, s.id)) : ""}
                              </button>
                            : <Button size="sm" variant="outline" onClick={() => setFeesModal(s)}>Mark owing</Button>}
                        </td>
                        <td className={styles.actionCell}>
                          <Button size="sm" variant="sky" onClick={() => openEditStudent(s)}>✏️ Edit Info</Button>
                          <Button size="sm" variant="teal" onClick={() => openAffective(s)}>📊 Affective</Button>
                          <Button size="sm" variant="red" onClick={() => deleteStudent(s.id)}>🗑</Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ── TEACHERS TAB ── */}
      {activeTab === "teachers" && (
        <div className="anim-fade-up">
          <Card>
            <div className={styles.cardTopRow}>
              <span className={styles.cardTitle}>👨‍🏫 Teachers</span>
              <Button size="sm" onClick={() => setTeacherModal(true)}>➕ Add Teacher</Button>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead><tr><th>#</th><th>Teacher Name</th><th>Assigned Subjects</th><th>Role</th><th>Login PIN</th><th>Actions</th></tr></thead>
                <tbody>
                  {!db.teachers.length ? (
                    <tr><td colSpan={6} className={styles.emptyCell}>No teachers yet.</td></tr>
                  ) : db.teachers.map((t, i) => {
                    const teacherSubIds = getTeacherSubjectIds(t);
                    const teacherSubs = db.subjects.filter((s) => teacherSubIds.includes(s.id));
                    const teacherRoles = [];
                    const fmClasses = Object.entries(roles.formMasters || {}).filter(([,tid]) => tid === t.id).map(([cls]) => cls);
                    if (fmClasses.length > 0) teacherRoles.push(`Form Master (${fmClasses.join(", ")})`);
                    else if (roles.formMaster === t.id) teacherRoles.push("Form Master");
                    if (roles.houseMistress === t.id) teacherRoles.push("House Mistress");
                    if (roles.principal === t.id) teacherRoles.push("Principal");
                    return (
                      <tr key={t.id}>
                        <td>{i + 1}</td>
                        <td className={styles.bold}>{t.name}</td>
                        <td>
                          {teacherSubs.length > 0
                            ? teacherSubs.map((s) => (
                                <span key={s.id} className={styles.subjectBadge} style={{ marginRight: 4, marginBottom: 2, display: "inline-block", background: s.section === "SSS" ? "#dbeafe" : s.section === "JSS" ? "#d1fae5" : "#f3e8ff" }}>
                                  {s.name} <span style={{ fontSize: 10, opacity: 0.75 }}>({s.section || "All"})</span>
                                </span>
                              ))
                            : <em className={styles.muted}>Unassigned</em>}
                        </td>
                        <td>{teacherRoles.length ? teacherRoles.map((r) => <span key={r} className={styles.rolePill}>{r}</span>) : <em className={styles.muted}>—</em>}</td>
                        <td>
                          <div className={styles.pinCell}>
                            <code className={styles.pinCode}>{t.pin}</code>
                            <button
                              className={styles.copyPinBtn}
                              title="Copy PIN"
                              onClick={() => {
                                navigator.clipboard?.writeText(t.pin).catch(() => {});
                                toast(`📋 PIN ${t.pin} copied for ${t.name}`);
                              }}
                            >📋</button>
                          </div>
                        </td>
                        <td className={styles.actionCell}>
                          <Button size="sm" variant="sky" onClick={() => openEditTeacher(t)}>✏️ Edit</Button>
                          <Button size="sm" variant="red" onClick={() => deleteTeacher(t.id)}>🗑 Remove</Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {db.teachers.length > 0 && (
              <p className={styles.pinHint} style={{ marginTop: 10 }}>
                📱 Teachers can log in from <strong>any device</strong> (phone, tablet, laptop) using their PIN at this app's URL.
              </p>
            )}
          </Card>
        </div>
      )}

      {/* ── SUBJECTS TAB ── */}
      {activeTab === "subjects" && (
        <div className="anim-fade-up">
          <Card>
            <div className={styles.cardTopRow}>
              <span className={styles.cardTitle}>📚 Subjects</span>
              <Button size="sm" onClick={() => setSubjectModal(true)}>➕ Add Subject</Button>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead><tr>
                  <th style={{ width:32 }}></th>
                  <th>#</th><th>Subject Name</th><th>Scope</th><th>Assigned Teacher</th><th>Actions</th>
                </tr></thead>
                <tbody>
                  {!db.subjects.length ? (
                    <tr><td colSpan={6} className={styles.emptyCell}>No subjects yet.</td></tr>
                  ) : db.subjects.map((s, i) => {
                    const teachers  = db.teachers.filter((t) => getTeacherSubjectIds(t).includes(s.id));
                    const isDragging = dragIdx === i;
                    const isDragOver = dragIdx !== null && dragIdx !== i;
                    return (
                      <tr
                        key={s.id}
                        draggable
                        onDragStart={() => setDragIdx(i)}
                        onDragEnd={() => setDragIdx(null)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIdx === null || dragIdx === i) return;
                          updateDB((d) => {
                            const arr = [...d.subjects];
                            const [moved] = arr.splice(dragIdx, 1);
                            arr.splice(i, 0, moved);
                            d.subjects = arr;
                            return d;
                          });
                          setDragIdx(null);
                        }}
                        style={{
                          opacity:    isDragging ? 0.4 : 1,
                          background: isDragOver ? "#f0f9ff" : undefined,
                          borderTop:  isDragOver && i < dragIdx ? "2px solid #0ea5e9" : undefined,
                          borderBottom: isDragOver && i > dragIdx ? "2px solid #0ea5e9" : undefined,
                          transition: "background 0.1s",
                        }}
                      >
                        <td style={{ cursor:"grab", textAlign:"center", color:"#94a3b8", fontSize:18, userSelect:"none", padding:"0 6px" }}
                            title="Drag to reorder">⠿</td>
                        <td>{i + 1}</td>
                        <td className={styles.bold}>{s.name}</td>
                        <td>
                          <span style={{ display:"inline-block", padding:"2px 8px", borderRadius:12, fontSize:11, fontWeight:700, background: s.section === "SSS" ? "#dbeafe" : s.section === "JSS" ? "#d1fae5" : "#f3e8ff", color: s.section === "SSS" ? "#1d4ed8" : s.section === "JSS" ? "#065f46" : "#6d28d9", marginRight:6 }}>
                            {s.section || "All"}
                          </span>
                          {s.section === "SSS" && Array.isArray(s.streams) && s.streams.length > 0 && s.streams.map((st) => (
                            <span key={st} style={{ display:"inline-block", padding:"2px 6px", borderRadius:12, fontSize:10, fontWeight:700, marginRight:3,
                              background: st==="Science"?"#ede9fe":st==="Arts"?"#d1fae5":"#fef3c7",
                              color: st==="Science"?"#6d28d9":st==="Arts"?"#065f46":"#92400e" }}>
                              {st}
                            </span>
                          ))}
                        </td>
                        <td>{teachers.length > 0 ? teachers.map(t => t.name).join(", ") : <em className={styles.muted}>No teacher</em>}</td>
                        <td className={styles.actionCell}>
                          <Button size="sm" variant="sky" onClick={() => openEditSubject(s)}>✏️ Edit</Button>
                          <Button size="sm" variant="teal" onClick={() => setEnrollModal(s)}>👥 Enroll</Button>
                          <Button size="sm" variant="red" onClick={() => deleteSubject(s.id)}>🗑 Remove</Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ── RESULTS TAB ── */}
      {activeTab === "results" && (
        <div className="anim-fade-up">
          <div className={styles.filterBar}>
            <label className={styles.filterLabel}>Filter by Class:</label>
            <select className={styles.filterSelect} value={resultFilter} onChange={(e) => setResultFilter(e.target.value)}>
              <option value="">All Classes</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          {!classes.length ? (
            <div className={styles.emptyState}><div className={styles.emptyIcon}>📊</div><p>No students added yet.</p></div>
          ) : resultClasses.map((cls) => (
            <ClassResultsTable key={cls} className={cls} students={db.students.filter((s) => s.class === cls)} subjects={db.subjects} scores={db.scores} />
          ))}
        </div>
      )}

      {/* ── SCHOOL PROFILE TAB ── */}
      {activeTab === "school" && (
        <SchoolProfileTab school={school} toast={toast} />
      )}

      {/* ──────────────── MODALS ──────────────── */}

      {/* ══ ATTENDANCE MODAL ══ */}
      {attendanceModal && (
        <Modal open={true} title="📅 Attendance" onClose={() => setAttendanceModal(false)}>
          <div style={{ padding: "0 0 4px" }}>
            {/* School days open */}
            <div style={{ background:"#f0f9ff", border:"1.5px solid #bae6fd", borderRadius:10, padding:"12px 16px", marginBottom:18 }}>
              <label style={{ fontWeight:700, fontSize:13, color:"#0f172a", display:"block", marginBottom:8 }}>
                📆 Number of Days School Was Open This Term
              </label>
              <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                <input
                  type="number" min={0} max={365}
                  value={schoolDaysDraft}
                  onChange={(e) => setSchoolDaysDraft(Number(e.target.value))}
                  style={{ width:100, padding:"8px 12px", borderRadius:8, border:"1.5px solid #bae6fd", fontSize:15, fontWeight:700, fontFamily:"inherit", textAlign:"center" }}
                />
                <span style={{ fontSize:13, color:"#64748b" }}>days</span>
              </div>
            </div>

            {/* Per-student attendance */}
            <label style={{ fontWeight:700, fontSize:13, color:"#0f172a", display:"block", marginBottom:10 }}>
              👤 Days Each Student Was Present
            </label>
            {(() => {
              // Group by class for readability
              const byClass = {};
              const visibleStudents = classFilter
                ? db.students.filter(s => s.class === classFilter)
                : db.students;
              visibleStudents.forEach((s) => {
                if (!byClass[s.class]) byClass[s.class] = [];
                byClass[s.class].push(s);
              });
              return (
                <div style={{ maxHeight:420, overflowY:"auto", display:"flex", flexDirection:"column", gap:14 }}>
                  {Object.keys(byClass).sort().map((cls) => (
                    <div key={cls}>
                      <div style={{ fontWeight:700, fontSize:12, color:"#fff", background:"#0f172a", borderRadius:"8px 8px 0 0", padding:"6px 12px", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                        <span>{cls}</span>
                        {/* Quick-fill all with school days */}
                        <button
                          onClick={() => {
                            setAttendanceDraft((prev) => {
                              const updated = { ...prev };
                              byClass[cls].forEach((s) => { updated[s.id] = schoolDaysDraft; });
                              return updated;
                            });
                          }}
                          style={{ fontSize:11, padding:"2px 8px", borderRadius:6, border:"none", background:"rgba(255,255,255,0.15)", color:"#fff", cursor:"pointer" }}
                        >Fill all with {schoolDaysDraft || "?"}</button>
                      </div>
                      <div style={{ border:"1.5px solid #e2e8f0", borderTop:"none", borderRadius:"0 0 8px 8px", padding:"8px 12px", display:"flex", flexDirection:"column", gap:6 }}>
                        {byClass[cls].map((s) => (
                          <div key={s.id} style={{ display:"flex", alignItems:"center", gap:10 }}>
                            <span style={{ flex:1, fontSize:13, color:"#0f172a", fontWeight:500 }}>{s.name}</span>
                            <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                              <input
                                type="number" min={0} max={schoolDaysDraft || 365}
                                value={attendanceDraft[s.id] ?? ""}
                                onChange={(e) => setAttendanceDraft((prev) => ({ ...prev, [s.id]: e.target.value === "" ? "" : Number(e.target.value) }))}
                                style={{ width:72, padding:"5px 10px", borderRadius:8, border:"1.5px solid #e2e8f0", fontSize:13, fontWeight:700, fontFamily:"inherit", textAlign:"center" }}
                                placeholder="—"
                              />
                              <span style={{ fontSize:12, color:"#94a3b8" }}>/ {schoolDaysDraft || "?"}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}

            <div style={{ display:"flex", justifyContent:"flex-end", gap:10, marginTop:20 }}>
              <Button variant="outline" onClick={() => setAttendanceModal(false)}>Cancel</Button>
              <Button variant="emerald" onClick={() => {
                // Clean draft — drop empty strings, keep 0s
                const clean = {};
                Object.entries(attendanceDraft).forEach(([id, val]) => {
                  if (val !== "" && val !== undefined) clean[id] = Number(val);
                });
                updateDB((d) => {
                  d.schoolDays = schoolDaysDraft;
                  d.attendance = clean;
                  return d;
                });
                setAttendanceModal(false);
                toast("✅ Attendance saved.");
              }}>💾 Save Attendance</Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Add Student */}
      <Modal open={studentModal} onClose={() => setStudentModal(false)} title="Add New Student">
        <div className={styles.modalForm}>
          <Input label="Full Name" value={newStudent.name} onChange={(e) => setNewStudent((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Amara Johnson" />
          <Input label="Class" value={newStudent.class} onChange={(e) => setNewStudent((p) => ({ ...p, class: e.target.value }))} placeholder="e.g. JSS 1A" />
          {/* Stream selector — only relevant for SSS */}
          <SelectField label="Stream (SSS students only)" value={newStudent.stream || ""} onChange={(e) => setNewStudent((p) => ({ ...p, stream: e.target.value }))}>
            <option value="">— None / JSS —</option>
            <option value="Science">Science</option>
            <option value="Arts">Arts</option>
            <option value="Commercial">Commercial</option>
          </SelectField>
          <div className={styles.modalActions}>
            <Button variant="outline" onClick={() => setStudentModal(false)}>Cancel</Button>
            <Button onClick={addStudent}>Add Student</Button>
          </div>
        </div>
      </Modal>

      {/* Edit Student Info */}
      <Modal open={!!editStudentModal} onClose={() => setEditStudentModal(null)} title={`Edit Info — ${editStudentModal?.name || ""}`}>
        <div className={styles.modalForm}>
          <Input label="Student Name" value={editInfo.name} onChange={(e) => setEditInfo((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Adaeze Okonkwo" />
          <Input label="Admission Number" value={editInfo.admNo} onChange={(e) => setEditInfo((p) => ({ ...p, admNo: e.target.value }))} placeholder="e.g. FP/2024/001" />
          <SelectField label="Sex" value={editInfo.sex} onChange={(e) => setEditInfo((p) => ({ ...p, sex: e.target.value }))}>
            <option value="">— Select —</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </SelectField>
          <SelectField label="Stream (SSS students only)" value={editInfo.stream || ""} onChange={(e) => setEditInfo((p) => ({ ...p, stream: e.target.value }))}>
            <option value="">— None / JSS —</option>
            <option value="Science">Science</option>
            <option value="Arts">Arts</option>
            <option value="Commercial">Commercial</option>
          </SelectField>
          <p style={{ fontSize:12, color:"#64748b", margin:"2px 0 8px" }}>📅 Current term: <strong>{termLabel}</strong> — set school-wide from the top bar.</p>

          {/* Passport Photo */}
          <div>
            <label style={{ fontWeight: 700, fontSize: 13, display: "block", marginBottom: 6 }}>Passport Photo</label>
            {editInfo.passport && (
              <img src={editInfo.passport} alt="passport" style={{ width: 80, height: 90, objectFit: "cover", border: "2px solid #ccc", borderRadius: 4, display: "block", marginBottom: 6 }} />
            )}
            <input
              type="file"
              accept="image/*"
              style={{ fontSize: 12 }}
              onChange={async (e) => {
                const file = e.target.files[0];
                if (!file) return;
                const { compressImage } = await import("../../utils/imageUtils");
                const compressed = await compressImage(file, 200, 0.8);
                setEditInfo((p) => ({ ...p, passport: compressed }));
              }}
            />
            <p style={{ fontSize: 11, color: "#888", marginTop: 4 }}>Appears on the printed report card. Use a clear face photo.</p>
          </div>
          <div className={styles.modalActions}>
            <Button variant="outline" onClick={() => setEditStudentModal(null)}>Cancel</Button>
            <Button variant="emerald" onClick={saveStudentInfo}>💾 Save Info</Button>
          </div>
        </div>
      </Modal>

      {/* Affective ratings */}
      {termFeesModal && (
        <TermFeesModal
          db={db}
          onClose={() => setTermFeesModal(false)}
<<<<<<< HEAD
          onSave={({ fees, phone }) => {
            updateDB((d) => { d.nextTermFees = fees; d.schoolPhone = phone; return d; });
            toast("Fee settings saved.");
=======
          onSave={(fees) => {
            updateDB((d) => { d.nextTermFees = fees; return d; });
            toast("Next term fees saved.");
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
            setTermFeesModal(false);
          }}
        />
      )}

      {feesModal && (
        <FeesModal
          student={feesModal}
          entry={(db.feesOwing || {})[feesModal.id]}
          onClose={() => setFeesModal(null)}
          onSave={(amount) => {
            updateDB((d) => {
              if (!d.feesOwing) d.feesOwing = {};
              d.feesOwing[feesModal.id] = amount ? { amount } : {};
              return d;
            });
            toast(feesModal.name + " marked as owing.");
            setFeesModal(null);
          }}
          onClear={() => {
            updateDB((d) => { if (d.feesOwing) delete d.feesOwing[feesModal.id]; return d; });
            toast(feesModal.name + " cleared. The result is now available.");
            setFeesModal(null);
          }}
        />
      )}

      <Modal open={!!affectiveModal} onClose={() => setAffectiveModal(null)} title={`Affective Ratings — ${affectiveModal?.name || ""}`}>
        <div className={styles.affGrid}>
          <div className={styles.affHeader}>
            <span className={styles.affBehCol}>Behaviour</span>
            {GRADES_OPTS.map((g) => <span key={g} className={styles.affGradeHead}>{g}</span>)}
          </div>
          {BEHAVIOUR_ROWS.map((b) => (
            <div key={b} className={styles.affRow}>
              <span className={styles.affBehCol}>{b}</span>
              {GRADES_OPTS.map((g) => (
                <button
                  key={g}
                  className={[styles.affGradeBtn, affDraft[b] === g ? styles.affGradeSelected : ""].join(" ")}
                  onClick={() => setAffDraft((p) => ({ ...p, [b]: p[b] === g ? "" : g }))}
                >{g}</button>
              ))}
            </div>
          ))}
        </div>
        <div className={styles.affKey}>A = Excellent · B = Good · C = Fair · D = Poor · E = V.Poor</div>
        <div className={styles.modalActions} style={{ marginTop: 16 }}>
          <Button variant="outline" onClick={() => setAffectiveModal(null)}>Cancel</Button>
          <Button variant="emerald" onClick={saveAffective}>💾 Save Ratings</Button>
        </div>
      </Modal>

      {/* Roles assignment */}
      <Modal open={rolesModal} onClose={() => setRolesModal(false)} title="Assign Staff Roles">
        <p className={styles.pinHint} style={{ marginBottom: 16 }}>
          Form Masters are assigned per class. House Mistress and Principal have school-wide access.
        </p>
        <div className={styles.modalForm}>
          {/* School-wide roles */}
          {[
            { key: "houseMistress", label: "🏫 House Mistress" },
            { key: "principal",     label: "🎓 Principal" },
          ].map(({ key, label }) => (
            <SelectField key={key} label={label} value={rolesDraft[key] || ""} onChange={(e) => setRolesDraft((p) => ({ ...p, [key]: e.target.value }))}>
              <option value="">— Not assigned —</option>
              {db.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </SelectField>
          ))}

          {/* Per-class Form Masters */}
          <div style={{ marginTop: 16 }}>
            <label style={{ fontWeight: 700, fontSize: 13, color: "#0f172a", display: "block", marginBottom: 8 }}>📋 Form Masters (per class)</label>
            {classes.length === 0 ? (
              <p style={{ fontSize: 12, color: "#94a3b8" }}>No classes yet — add students first.</p>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {classes.map((cls) => (
                  <div key={cls} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ minWidth: 90, fontWeight: 600, fontSize: 13, color: "#334155" }}>{cls}</span>
                    <select
                      style={{ flex: 1, padding: "6px 10px", borderRadius: 8, border: "1.5px solid #e2e8f0", fontSize: 13, background: "#f8fafc" }}
                      value={(rolesDraft.formMasters || {})[cls] || ""}
                      onChange={(e) => setRolesDraft((p) => ({
                        ...p,
                        formMasters: { ...(p.formMasters || {}), [cls]: e.target.value }
                      }))}
                    >
                      <option value="">— Not assigned —</option>
                      {db.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={styles.modalActions}>
            <Button variant="outline" onClick={() => setRolesModal(false)}>Cancel</Button>
            <Button variant="emerald" onClick={saveRoles}>💾 Save Roles</Button>
          </div>
        </div>
      </Modal>

      {/* Edit Teacher */}
      <Modal open={!!editTeacherModal} onClose={() => { setEditTeacherModal(null); setNewTeacher({ name: "", subjects: [] }); }} title={`✏️ Edit Teacher — ${editTeacherModal?.name || ""}`}>
        <div className={styles.modalForm}>
          <Input label="Teacher Name" value={newTeacher.name} onChange={(e) => setNewTeacher((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Mr. Emeka Obi" />
          <Input label="PIN (leave unchanged to keep existing PIN)" value={newTeacher.pin || ""} onChange={(e) => setNewTeacher((p) => ({ ...p, pin: e.target.value }))} placeholder="e.g. 1234" />
          <div>
            <label style={{ display:"block", fontWeight:700, fontSize:12, textTransform:"uppercase", letterSpacing:"0.5px", color:"var(--muted)", marginBottom:8 }}>
              Assigned Subjects <span style={{ fontWeight:400 }}>(tick all that apply)</span>
            </label>
            {["JSS","SSS","both"].map((sec) => {
              const secSubjects = db.subjects.filter((s) => (s.section || "both") === sec);
              if (!secSubjects.length) return null;
              const secLabel = sec === "both" ? "All Levels" : sec;
              const secColor = sec === "SSS" ? "#1d4ed8" : sec === "JSS" ? "#065f46" : "#6d28d9";
              const secBg    = sec === "SSS" ? "#dbeafe" : sec === "JSS" ? "#d1fae5" : "#f3e8ff";
              return (
                <div key={sec} style={{ marginBottom:12 }}>
                  <div style={{ fontSize:11, fontWeight:700, color:secColor, background:secBg, padding:"2px 10px", borderRadius:20, display:"inline-block", marginBottom:6 }}>
                    {secLabel}
                  </div>
                  <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                    {secSubjects.map((s) => {
                      const checked = (newTeacher.subjects || []).includes(s.id);
                      return (
                        <label key={s.id} style={{ display:"flex", alignItems:"center", gap:5, cursor:"pointer", padding:"4px 10px", borderRadius:8, border:`1.5px solid ${checked ? secColor : "#e2e8f0"}`, background: checked ? secBg : "#f8fafc", fontSize:13, fontWeight: checked ? 700 : 400, color: checked ? secColor : "#374151", transition:"all 0.15s" }}>
                          <input type="checkbox" checked={checked} style={{ accentColor:secColor }}
                            onChange={() => {
                              setNewTeacher((p) => {
                                const arr = p.subjects || [];
                                return { ...p, subjects: checked ? arr.filter((id) => id !== s.id) : [...arr, s.id] };
                              });
                            }}
                          />
                          {s.name}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {db.subjects.length === 0 && <p style={{ fontSize:12, color:"#94a3b8" }}>Add subjects first before assigning teachers.</p>}
          </div>
          <div className={styles.modalActions}>
            <Button variant="outline" onClick={() => { setEditTeacherModal(null); setNewTeacher({ name: "", subjects: [] }); }}>Cancel</Button>
            <Button variant="emerald" onClick={saveEditTeacher}>💾 Save Changes</Button>
          </div>
        </div>
      </Modal>

      <Modal open={teacherModal} onClose={() => setTeacherModal(false)} title="Add New Teacher">
        <div className={styles.modalForm}>
          <Input label="Teacher Name" value={newTeacher.name} onChange={(e) => setNewTeacher((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Mr. Emeka Obi" />
          <Input label="PIN (leave unchanged to keep existing PIN)" value={newTeacher.pin || ""} onChange={(e) => setNewTeacher((p) => ({ ...p, pin: e.target.value }))} placeholder="e.g. 1234" />

          {/* Multi-subject checkboxes grouped by section */}
          <div>
            <label style={{ display:"block", fontWeight:700, fontSize:12, textTransform:"uppercase", letterSpacing:"0.5px", color:"var(--muted)", marginBottom:8 }}>
              Assigned Subjects <span style={{ fontWeight:400 }}>(tick all that apply)</span>
            </label>
            {["JSS","SSS","both"].map((sec) => {
              const secSubjects = db.subjects.filter((s) => (s.section || "both") === sec);
              if (!secSubjects.length) return null;
              const secLabel = sec === "both" ? "All Levels" : sec;
              const secColor = sec === "SSS" ? "#1d4ed8" : sec === "JSS" ? "#065f46" : "#6d28d9";
              const secBg    = sec === "SSS" ? "#dbeafe" : sec === "JSS" ? "#d1fae5" : "#f3e8ff";
              return (
                <div key={sec} style={{ marginBottom:12 }}>
                  <div style={{ fontSize:11, fontWeight:700, color:secColor, background:secBg, padding:"2px 10px", borderRadius:20, display:"inline-block", marginBottom:6 }}>
                    {secLabel}
                  </div>
                  <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                    {secSubjects.map((s) => {
                      const checked = (newTeacher.subjects || []).includes(s.id);
                      return (
                        <label key={s.id} style={{ display:"flex", alignItems:"center", gap:5, cursor:"pointer", padding:"4px 10px", borderRadius:8, border:`1.5px solid ${checked ? secColor : "#e2e8f0"}`, background: checked ? secBg : "#f8fafc", fontSize:13, fontWeight: checked ? 700 : 400, color: checked ? secColor : "#374151", transition:"all 0.15s" }}>
                          <input type="checkbox" checked={checked} style={{ accentColor:secColor }}
                            onChange={() => {
                              setNewTeacher((p) => {
                                const arr = p.subjects || [];
                                return { ...p, subjects: checked ? arr.filter((id) => id !== s.id) : [...arr, s.id] };
                              });
                            }}
                          />
                          {s.name}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {db.subjects.length === 0 && <p style={{ fontSize:12, color:"#94a3b8" }}>Add subjects first before assigning teachers.</p>}
          </div>

          <p className={styles.pinHint}>
            🔐 A unique 6-digit login PIN will be <strong>automatically generated</strong> for this teacher. Share it with them — they can use it to log in from any device.
          </p>
          <div className={styles.modalActions}>
            <Button variant="outline" onClick={() => setTeacherModal(false)}>Cancel</Button>
            <Button onClick={addTeacher}>Add Teacher</Button>
          </div>
        </div>
      </Modal>

      {/* ══ GRADE CONFIG MODAL ══ */}
      {gradeModal && (
        <Modal open={true} title="⚙️ Grade Configuration" onClose={() => setGradeModal(false)}>
          <div style={{ padding:"0 0 4px" }}>
            <p style={{ fontSize:13, color:"#64748b", marginBottom:16 }}>
              Set grade ranges and their interpretations. These appear on every result slip.
            </p>
            <div style={{ display:"grid", gridTemplateColumns:"70px 60px 60px 1fr", gap:"6px 8px", alignItems:"center", marginBottom:8 }}>
              <span style={{ fontSize:11, fontWeight:700, color:"#94a3b8", textTransform:"uppercase" }}>Grade</span>
              <span style={{ fontSize:11, fontWeight:700, color:"#94a3b8", textTransform:"uppercase" }}>Min</span>
              <span style={{ fontSize:11, fontWeight:700, color:"#94a3b8", textTransform:"uppercase" }}>Max</span>
              <span style={{ fontSize:11, fontWeight:700, color:"#94a3b8", textTransform:"uppercase" }}>Interpretation</span>
            </div>
            <div style={{ maxHeight:380, overflowY:"auto", display:"flex", flexDirection:"column", gap:6 }}>
              {gradeDraft.map((row, i) => (
                <div key={i} style={{ display:"grid", gridTemplateColumns:"70px 60px 60px 1fr auto", gap:"6px 8px", alignItems:"center" }}>
                  <input
                    value={row.grade}
                    onChange={(e) => setGradeDraft((prev) => prev.map((r,j) => j===i ? {...r, grade:e.target.value} : r))}
                    style={{ padding:"6px 8px", borderRadius:7, border:"1.5px solid #e2e8f0", fontSize:13, fontWeight:700, textAlign:"center", fontFamily:"inherit", color: row.color || "#0f172a" }}
                  />
                  <input type="number" min={0} max={100}
                    value={row.min}
                    onChange={(e) => setGradeDraft((prev) => prev.map((r,j) => j===i ? {...r, min:Number(e.target.value)} : r))}
                    style={{ padding:"6px 8px", borderRadius:7, border:"1.5px solid #e2e8f0", fontSize:13, textAlign:"center", fontFamily:"inherit" }}
                  />
                  <input type="number" min={0} max={100}
                    value={row.max}
                    onChange={(e) => setGradeDraft((prev) => prev.map((r,j) => j===i ? {...r, max:Number(e.target.value)} : r))}
                    style={{ padding:"6px 8px", borderRadius:7, border:"1.5px solid #e2e8f0", fontSize:13, textAlign:"center", fontFamily:"inherit" }}
                  />
                  <input
                    value={row.label}
                    onChange={(e) => setGradeDraft((prev) => prev.map((r,j) => j===i ? {...r, label:e.target.value} : r))}
                    style={{ padding:"6px 10px", borderRadius:7, border:"1.5px solid #e2e8f0", fontSize:13, fontFamily:"inherit" }}
                    placeholder="e.g. Excellent"
                  />
                  <button onClick={() => setGradeDraft((prev) => prev.filter((_,j) => j!==i))}
                    style={{ width:28, height:28, borderRadius:7, border:"none", background:"#fee2e2", color:"#dc2626", cursor:"pointer", fontSize:14, display:"flex", alignItems:"center", justifyContent:"center" }}>✕</button>
                </div>
              ))}
            </div>
            <button
              onClick={() => setGradeDraft((prev) => [...prev, { grade:"", min:0, max:0, label:"", color:"#374151", bg:"#f1f5f9" }])}
              style={{ fontSize:12, padding:"5px 12px", borderRadius:8, border:"1.5px dashed #e2e8f0", background:"#f8fafc", cursor:"pointer", color:"#64748b", marginTop:10, width:"100%" }}
            >+ Add Grade</button>
            <div style={{ display:"flex", justifyContent:"flex-end", gap:10, marginTop:18 }}>
              <Button variant="outline" onClick={() => setGradeModal(false)}>Cancel</Button>
              <Button variant="emerald" onClick={() => {
                updateDB((d) => { d.gradeConfig = gradeDraft; return d; });
                setGradeModal(false);
                toast("✅ Grade configuration saved.");
              }}>💾 Save Config</Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ══ NEXT TERM DATE MODAL ══ */}
      {nextTermModal && (
        <Modal open={true} title="📅 Next Term Resume Date" onClose={() => setNextTermModal(false)}>
          <div style={{ padding:"0 0 8px" }}>
            <p style={{ fontSize:13, color:"#64748b", marginBottom:16 }}>
              Set the date when the next term begins. This will appear at the bottom of every printed result sheet.
            </p>
            <Input
              label="Resume Date"
              value={nextTermDraft}
              onChange={(e) => setNextTermDraft(e.target.value)}
              placeholder="e.g. Monday, 15th September 2025"
            />
            <p style={{ fontSize:12, color:"#94a3b8", marginTop:6 }}>
              You can type any format — e.g. "15th September 2025" or "Monday, 15 Sept."
            </p>
            <div style={{ display:"flex", justifyContent:"flex-end", gap:10, marginTop:20 }}>
              <Button variant="outline" onClick={() => setNextTermModal(false)}>Cancel</Button>
              <Button variant="emerald" onClick={() => {
                updateDB((d) => { d.nextTermDate = nextTermDraft.trim(); return d; });
                setNextTermModal(false);
                toast("✅ Next term date saved.");
              }}>💾 Save Date</Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ══ ENROLLMENT MODAL ══ */}
      {enrollModal && (
        <EnrollModal
          subject={enrollModal}
          db={db}
          updateDB={updateDB}
          toast={toast}
          onClose={() => setEnrollModal(null)}
        />
      )}

      {/* ══ PROMOTION MODAL ══ */}
      {promotionModal && (
        <PromotionModal
          db={db}
          updateDB={updateDB}
          toast={toast}
          termLabel={termLabel}
          onClose={() => setPromotionModal(false)}
        />
      )}

      {/* Edit Subject */}
      <Modal open={!!editSubjectModal} onClose={() => { setEditSubjectModal(null); setNewSubject(""); setNewSubjectSection("JSS"); setNewSubjectStreams([]); }} title={`✏️ Edit Subject — ${editSubjectModal?.name || ""}`}>
        <div className={styles.modalForm}>
          <Input label="Subject Name" value={newSubject} onChange={(e) => setNewSubject(e.target.value)} placeholder="e.g. Mathematics" />
          <SelectField label="Section (who studies this subject?)" value={newSubjectSection} onChange={(e) => setNewSubjectSection(e.target.value)}>
            <option value="JSS">JSS only (Junior Secondary)</option>
            <option value="SSS">SSS only (Senior Secondary)</option>
            <option value="both">Both JSS and SSS</option>
          </SelectField>
          <p className={styles.pinHint}>This ensures JSS results only include JSS subjects and SSS results only include SSS subjects.</p>
          {newSubjectSection === "SSS" && (
            <div>
              <label style={{ fontWeight: 700, fontSize: 13, color: "#0f172a", display: "block", marginBottom: 6 }}>
                SSS Streams (leave all unchecked = applies to all streams)
              </label>
              {["Science", "Arts", "Commercial"].map((s) => (
                <label key={s} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, fontSize: 13, cursor: "pointer" }}>
                  <input type="checkbox" checked={newSubjectStreams.includes(s)}
                    onChange={(e) => setNewSubjectStreams((prev) => e.target.checked ? [...prev, s] : prev.filter((x) => x !== s))} />
                  {s}
                </label>
              ))}
              <p style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>
                e.g. Physics → Science only · Economics → Arts + Commercial · English → leave all unchecked (core)
              </p>
            </div>
          )}
          <div className={styles.modalActions}>
            <Button variant="outline" onClick={() => { setEditSubjectModal(null); setNewSubject(""); setNewSubjectSection("JSS"); setNewSubjectStreams([]); }}>Cancel</Button>
            <Button variant="emerald" onClick={saveEditSubject}>💾 Save Changes</Button>
          </div>
        </div>
      </Modal>

      {/* Add Subject */}
      <Modal open={subjectModal} onClose={() => setSubjectModal(false)} title="Add New Subject">
        <div className={styles.modalForm}>
          <Input label="Subject Name" value={newSubject} onChange={(e) => setNewSubject(e.target.value)} placeholder="e.g. Mathematics" />
          <SelectField label="Section (who studies this subject?)" value={newSubjectSection} onChange={(e) => setNewSubjectSection(e.target.value)}>
            <option value="JSS">JSS only (Junior Secondary)</option>
            <option value="SSS">SSS only (Senior Secondary)</option>
            <option value="both">Both JSS and SSS</option>
          </SelectField>
          <p className={styles.pinHint}>This ensures JSS results only include JSS subjects and SSS results only include SSS subjects.</p>
          {newSubjectSection === "SSS" && (
            <div>
              <label style={{ fontWeight: 700, fontSize: 13, color: "#0f172a", display: "block", marginBottom: 6 }}>
                SSS Streams (leave all unchecked = applies to all streams)
              </label>
              {["Science", "Arts", "Commercial"].map((s) => (
                <label key={s} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, fontSize: 13, cursor: "pointer" }}>
                  <input type="checkbox" checked={newSubjectStreams.includes(s)}
                    onChange={(e) => setNewSubjectStreams((prev) => e.target.checked ? [...prev, s] : prev.filter((x) => x !== s))} />
                  {s}
                </label>
              ))}
              <p style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>
                e.g. Physics → Science only · Economics → Arts + Commercial · English → leave all unchecked (core)
              </p>
            </div>
          )}
          <div className={styles.modalActions}>
            <Button variant="outline" onClick={() => setSubjectModal(false)}>Cancel</Button>
            <Button onClick={addSubject}>Add Subject</Button>
          </div>
        </div>
      </Modal>

      {/* ══════════════ PAST TERMS TAB ══════════════ */}
      {activeTab === "pastterms" && (() => {
        if (!pastTermsLoaded) { loadPastTerms(); }
        return (
          <div className="anim-fade-up">
            <Card>
              <div className={styles.cardTopRow}>
                <span className={styles.cardTitle}>📂 Past Terms Archive</span>
                <Button size="sm" variant="outline" onClick={() => { setPastTermsLoaded(false); loadPastTerms(); }}>🔄 Refresh</Button>
              </div>
              {!pastTermsLoaded ? (
                <p style={{ padding: 20, color: "#64748b" }}>Loading past terms…</p>
              ) : pastTerms.length === 0 ? (
                <div style={{ padding: "40px 20px", textAlign: "center", color: "#64748b" }}>
                  <div style={{ fontSize: 40 }}>📭</div>
                  <p style={{ marginTop: 12 }}>No archived terms yet. Use the <strong>📦 End of Term</strong> button to archive your first term.</p>
                </div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr><th>#</th><th>Term</th><th>Students</th><th>Subjects</th><th>Archived On</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                      {pastTerms.map((term, i) => (
                        <tr key={term.id}>
                          <td>{i + 1}</td>
                          <td className={styles.bold}>{term.termLabel}</td>
                          <td>{(term.students || []).length}</td>
                          <td>{(term.subjects || []).length}</td>
                          <td className={styles.muted}>{new Date(term.archivedAt).toLocaleDateString("en-GB", { day:"2-digit", month:"short", year:"numeric" })}</td>
                          <td className={styles.actionCell}>
                            <Button size="sm" variant="sky" onClick={() => setViewingTerm(term)}>👁️ View & Print</Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        );
      })()}

      {/* ══ ARCHIVE MODAL ══ */}
      {archiveModal && (
        <Modal open={true} title={archiveStep === 1 ? "📦 End of Term" : "✅ Term Archived!"} onClose={() => { setArchiveModal(false); setArchiveStep(1); }}>
          {archiveStep === 1 ? (
            <div style={{ padding: "0 0 8px" }}>
              <div style={{ background: "#fef3c7", border: "1.5px solid #f59e0b", borderRadius: 10, padding: "12px 16px", marginBottom: 18, fontSize: 13, color: "#78350f" }}>
                ⚠️ This will <strong>save all current scores, comments and ratings</strong> to the archive, then <strong>clear the result book</strong> ready for the next term. Students, teachers and subjects will stay.
              </div>
              <Input label="Term Name" value={archiveLabel} onChange={(e) => { setArchiveLabel(e.target.value); setArchiveErr(""); }} placeholder="e.g. First Term 2024/2025" />
              <p style={{ fontSize: 12, color: "#94a3b8", marginTop: 4 }}>This label will appear in the Past Terms archive.</p>
              {archiveErr && <div style={{ background: "#fef2f2", border: "1.5px solid #fca5a5", borderRadius: 8, padding: "10px 14px", color: "#dc2626", fontSize: 13, marginTop: 10 }}>⚠️ {archiveErr}</div>}
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
                <Button variant="outline" onClick={() => setArchiveModal(false)} disabled={archiveBusy}>Cancel</Button>
                <Button variant="red" onClick={handleArchiveAndReset} disabled={archiveBusy}>
                  {archiveBusy ? "Archiving…" : "📦 Archive & Reset for New Term"}
                </Button>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: "center", padding: "10px 0 20px" }}>
              <div style={{ fontSize: 52 }}>🎉</div>
              <h3 style={{ margin: "12px 0 8px", color: "#0f172a" }}>"{archiveLabel}" archived!</h3>
              <p style={{ color: "#64748b", fontSize: 14, maxWidth: 340, margin: "0 auto 20px" }}>
                All scores and comments have been saved. The result book is now clean and ready for the next term.
              </p>
              <Button variant="emerald" onClick={() => { setArchiveModal(false); setArchiveStep(1); setActiveTab("pastterms"); setPastTermsLoaded(false); loadPastTerms(); }}>
                📂 View Past Terms
              </Button>
            </div>
          )}
        </Modal>
      )}

      {/* ══ VIEW PAST TERM MODAL ══ */}
      {viewingTerm && (
        <Modal open={true} title={`📋 Results — ${viewingTerm.termLabel}`} onClose={() => setViewingTerm(null)}>
          <div style={{ padding: "0 0 8px" }}>
            <p style={{ color: "#64748b", fontSize: 13, marginBottom: 16 }}>
              Archived on {new Date(viewingTerm.archivedAt).toLocaleDateString("en-GB", { weekday:"long", day:"2-digit", month:"long", year:"numeric" })} · {(viewingTerm.students||[]).length} students · {(viewingTerm.subjects||[]).length} subjects
            </p>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#0f172a", color: "#fff" }}>
                    <th style={{ padding: "8px 10px", textAlign: "left" }}>Student</th>
                    <th style={{ padding: "8px 10px" }}>Class</th>
                    {(viewingTerm.subjects||[]).map((s) => (
                      <th key={s.id} style={{ padding: "8px 6px", fontSize: 11 }}>{s.name}</th>
                    ))}
                    <th style={{ padding: "8px 10px" }}>Total</th>
                    <th style={{ padding: "8px 10px" }}>Position</th>
                  </tr>
                </thead>
                <tbody>
                  {(viewingTerm.students||[]).map((stu, i) => {
                    let grandTotal = 0;
                    return (
                      <tr key={stu.id} style={{ background: i % 2 === 0 ? "#f8fafc" : "#fff" }}>
                        <td style={{ padding: "7px 10px", fontWeight: 700 }}>{stu.name}</td>
                        <td style={{ padding: "7px 10px", textAlign: "center" }}>{stu.class}</td>
                        {(viewingTerm.subjects||[]).map((sub) => {
                          const sc = ((viewingTerm.scores||{})[stu.id]||{})[sub.id]||{};
                          const total = (Number(sc.t1)||0)+(Number(sc.t2)||0)+(Number(sc.exam)||0);
                          if (sc.t1 !== undefined) grandTotal += total;
                          return <td key={sub.id} style={{ padding: "7px 6px", textAlign: "center" }}>{sc.t1 !== undefined ? total : "—"}</td>;
                        })}
                        <td style={{ padding: "7px 10px", textAlign: "center", fontWeight: 700 }}>{grandTotal || "—"}</td>
                        <td style={{ padding: "7px 10px", textAlign: "center" }}>
                          {(() => {
                            const classMates = (viewingTerm.students||[]).filter(s=>s.class===stu.class);
                            const ranked = rankStudents(classMates, viewingTerm.scores||{}, viewingTerm.subjects||[]);
                            const ordinal = (n) => { const s=["th","st","nd","rd"],v=n%100; return n+(s[(v-20)%10]||s[v]||s[0]); };
                            const pos = ranked.find(r=>r.id===stu.id)?.pos;
                            return pos ? ordinal(pos) : "—";
                          })()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
              <Button variant="gold" onClick={() => printResults(viewingTerm)}>
                🖨️ Print This Term's Results
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {/* ══ PAYWALL ══ */}
      {paywallAction && (
        <PaywallScreen
          status={planStatus}
          onClose={() => setPaywallAction(null)}
        />
      )}
    </div>
  );
}

// ─── ChangePasswordForm ──────────────────────────────────────────────────────────
function ChangePasswordForm({ toast }) {
  const [cur,  setCur]  = React.useState("");
  const [next, setNext] = React.useState("");
  const [conf, setConf] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err,  setErr]  = React.useState("");
  const [ok,   setOk]   = React.useState(false);

  async function handleChange() {
    setErr(""); setOk(false);
    if (!cur.trim())  return setErr("Enter your current password.");
    if (next.length < 6) return setErr("New password must be at least 6 characters.");
    if (next !== conf) return setErr("New passwords do not match.");
    setBusy(true);
    const { changeSchoolPassword } = await import("../../utils/firebaseAuth");
    const result = await changeSchoolPassword(cur, next);
    setBusy(false);
    if (!result.ok) return setErr(result.message);
    setCur(""); setNext(""); setConf("");
    setOk(true);
    toast("✅ Password changed successfully.");
  }

  async function handleForgot() {
    const { sendPasswordReset } = await import("../../utils/firebaseAuth");
    const email = window.prompt("Enter your school email address to receive a reset link:");
    if (!email) return;
    const result = await sendPasswordReset(email.trim());
    if (result.ok) toast("📧 Password reset email sent. Check your inbox.");
    else toast("Error: " + result.message, "error");
  }

  const inputStyle = { width:"100%", padding:"10px 14px", borderRadius:9, border:"1.5px solid #e2e8f0", fontSize:14, fontFamily:"inherit", outline:"none", marginBottom:10, boxSizing:"border-box" };

  return (
    <div style={{ maxWidth:420 }}>
      <input type="password" placeholder="Current password" value={cur}  onChange={e=>{setCur(e.target.value);setErr("");setOk(false);}} style={inputStyle} />
      <input type="password" placeholder="New password (min 6 chars)" value={next} onChange={e=>{setNext(e.target.value);setErr("");}} style={inputStyle} />
      <input type="password" placeholder="Confirm new password" value={conf} onChange={e=>{setConf(e.target.value);setErr("");}} style={inputStyle} />
      {err && <div style={{background:"#fef2f2",border:"1.5px solid #fca5a5",borderRadius:8,padding:"9px 14px",color:"#dc2626",fontSize:13,marginBottom:10}}>⚠️ {err}</div>}
      {ok  && <div style={{background:"#f0fdf4",border:"1.5px solid #86efac",borderRadius:8,padding:"9px 14px",color:"#059669",fontSize:13,marginBottom:10}}>✅ Password updated successfully.</div>}
      <div style={{display:"flex",gap:10,alignItems:"center"}}>
        <button onClick={handleChange} disabled={busy} style={{padding:"10px 22px",background:"var(--navy)",color:"#fff",border:"none",borderRadius:9,fontFamily:"inherit",fontSize:14,fontWeight:700,cursor:busy?"not-allowed":"pointer",opacity:busy?0.7:1}}>
          {busy ? "Changing…" : "🔑 Change Password"}
        </button>
        <button onClick={handleForgot} style={{fontSize:13,color:"var(--teal)",background:"none",border:"none",cursor:"pointer",fontFamily:"inherit",textDecoration:"underline"}}>
          Forgot password?
        </button>
      </div>
    </div>
  );
}

// ─── SchoolProfileTab ─────────────────────────────────────────────────────────
// Inline sub-component — lets the admin edit school name, principal, address, logo.
// Changes are saved to Firestore via SchoolContext.updateProfile.

function SchoolProfileTab({ school, toast }) {
  const { updateProfile } = useSchool();
  const [name,      setName]      = React.useState(school.schoolName    || "");
  const [principal, setPrincipal] = React.useState(school.principalName || "");
  const [address,   setAddress]   = React.useState(school.address       || "");
  const [logo,      setLogo]      = React.useState(school.logo          || "");
  const [saving,    setSaving]    = React.useState(false);
  const fileRef = useRef(null);

  // Keep form in sync if school prop updates (e.g. first load from Firestore)
  React.useEffect(() => {
    setName(school.schoolName    || "");
    setPrincipal(school.principalName || "");
    setAddress(school.address       || "");
    setLogo(school.logo            || "");
  }, [school]);

  async function handleLogoChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Please upload an image file.", "error");
    if (file.size > 5 * 1024 * 1024) return toast("Logo must be smaller than 5 MB.", "error");
    try {
      const compressed = await compressImage(file, 400, 0.75);
      setLogo(compressed);
    } catch {
      toast("Could not process the image. Try a different file.", "error");
    }
  }

  async function handleSave() {
    if (!name.trim()) return toast("School name is required.", "error");
    setSaving(true);
    const result = await updateProfile({
      schoolName:    name.trim(),
      principalName: principal.trim(),
      address:       address.trim(),
      logo,
    });
    setSaving(false);
    if (result.ok) toast("✅ School profile saved. Report cards will reflect these changes.");
    else toast("❌ Save failed: " + result.message, "error");
  }

  return (
    <div className="anim-fade-up" style={{ maxWidth: 680 }}>
      <div style={{ background:"#fff", borderRadius:16, padding:"32px 36px", boxShadow:"0 4px 24px rgba(15,31,53,0.08)", border:"1px solid var(--border)" }}>
        <div style={{ marginBottom:24 }}>
          <h2 style={{ fontFamily:'"Playfair Display",serif', fontSize:22, color:"var(--navy)", marginBottom:4 }}>🏫 School Profile</h2>
          <p style={{ fontSize:13, color:"var(--muted)" }}>This information appears on every printed report card.</p>
        </div>

        {/* Logo section */}
        <div style={{ display:"flex", gap:24, alignItems:"flex-start", marginBottom:24, flexWrap:"wrap" }}>
          <div
            style={{ width:120, height:120, border:"2px dashed var(--border)", borderRadius:16, background:"#f8fafc", display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", overflow:"hidden", flexShrink:0 }}
            onClick={() => fileRef.current.click()}
          >
            {logo
              ? <img src={logo} alt="School logo" style={{ width:"100%", height:"100%", objectFit:"contain", padding:8 }} />
              : <div style={{ textAlign:"center", color:"var(--muted)", padding:12 }}>
                  <div style={{ fontSize:28 }}>🏫</div>
                  <div style={{ fontSize:11, marginTop:6, fontWeight:600 }}>Click to upload logo</div>
                  <div style={{ fontSize:10, marginTop:2 }}>PNG · JPG · SVG</div>
                </div>
            }
          </div>
          <div style={{ flex:1, minWidth:200 }}>
            <p style={{ fontSize:12, fontWeight:700, color:"var(--muted)", textTransform:"uppercase", letterSpacing:"0.5px", marginBottom:8 }}>School Logo</p>
            <p style={{ fontSize:13, color:"var(--muted)", marginBottom:10, lineHeight:1.5 }}>
              This logo will appear in the top-left of every report card. Recommended: square PNG, at least 200×200px, max 2 MB.
            </p>
            <div style={{ display:"flex", gap:8 }}>
              <button
                onClick={() => fileRef.current.click()}
                style={{ padding:"8px 16px", background:"var(--navy)", color:"#fff", border:"none", borderRadius:8, fontFamily:'"Outfit",sans-serif', fontSize:13, fontWeight:700, cursor:"pointer" }}
              >
                {logo ? "Change Logo" : "Upload Logo"}
              </button>
              {logo && (
                <button
                  onClick={() => setLogo("")}
                  style={{ padding:"8px 16px", background:"#fee2e2", color:"var(--red)", border:"none", borderRadius:8, fontFamily:'"Outfit",sans-serif', fontSize:13, fontWeight:700, cursor:"pointer" }}
                >
                  Remove
                </button>
              )}
            </div>
          </div>
          <input ref={fileRef} type="file" accept="image/*" onChange={handleLogoChange} style={{ display:"none" }} />
        </div>

        {/* Text fields */}
        <div style={{ display:"grid", gap:16 }}>
          <div>
            <label style={{ display:"block", fontSize:12, fontWeight:700, color:"var(--muted)", textTransform:"uppercase", letterSpacing:"0.5px", marginBottom:7 }}>
              Name of School <span style={{ color:"var(--red)" }}>*</span>
            </label>
            <input
              type="text" value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Future Pride Model Secondary School"
              style={{ width:"100%", padding:"12px 16px", border:"2px solid var(--border)", borderRadius:10, fontFamily:'"Outfit",sans-serif', fontSize:15, color:"var(--navy)", background:"#f8fafc", outline:"none" }}
              onFocus={(e) => e.target.style.borderColor = "var(--gold)"}
              onBlur={(e) => e.target.style.borderColor = "var(--border)"}
            />
          </div>

          <div>
            <label style={{ display:"block", fontSize:12, fontWeight:700, color:"var(--muted)", textTransform:"uppercase", letterSpacing:"0.5px", marginBottom:7 }}>
              Principal / Head Teacher Name
            </label>
            <input
              type="text" value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
              placeholder="e.g. Mr. James Okafor"
              style={{ width:"100%", padding:"12px 16px", border:"2px solid var(--border)", borderRadius:10, fontFamily:'"Outfit",sans-serif', fontSize:15, color:"var(--navy)", background:"#f8fafc", outline:"none" }}
              onFocus={(e) => e.target.style.borderColor = "var(--gold)"}
              onBlur={(e) => e.target.style.borderColor = "var(--border)"}
            />
          </div>

          <div>
            <label style={{ display:"block", fontSize:12, fontWeight:700, color:"var(--muted)", textTransform:"uppercase", letterSpacing:"0.5px", marginBottom:7 }}>
              School Address
            </label>
            <textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              rows={2}
              placeholder="e.g. B 21, Zaria Road, By Benin Street, Kaduna"
              style={{ width:"100%", padding:"12px 16px", border:"2px solid var(--border)", borderRadius:10, fontFamily:'"Outfit",sans-serif', fontSize:15, color:"var(--navy)", background:"#f8fafc", outline:"none", resize:"vertical" }}
              onFocus={(e) => e.target.style.borderColor = "var(--gold)"}
              onBlur={(e) => e.target.style.borderColor = "var(--border)"}
            />
          </div>
        </div>

        {/* Preview strip */}
        {(name || address) && (
          <div style={{ marginTop:20, padding:"14px 18px", background:"#f8fafc", border:"1.5px solid var(--border)", borderRadius:12 }}>
            <p style={{ fontSize:11, fontWeight:700, color:"var(--muted)", textTransform:"uppercase", letterSpacing:"0.5px", marginBottom:8 }}>Report Card Preview</p>
            <div style={{ display:"flex", alignItems:"center", gap:12 }}>
              {logo && <img src={logo} alt="logo" style={{ width:44, height:44, objectFit:"contain", borderRadius:6 }} />}
              <div>
                <div style={{ fontSize:13, fontWeight:900, textTransform:"uppercase", letterSpacing:"0.5px" }}>{name || "School Name"}</div>
                <div style={{ fontSize:11, color:"var(--muted)", marginTop:2 }}>{address || "School Address"}</div>
                {principal && <div style={{ fontSize:11, color:"var(--muted)", fontWeight:600 }}>Principal: {principal}</div>}
              </div>
            </div>
          </div>
        )}

        {/* Save button */}
        {/* Change Password */}
        <div style={{ marginTop:28, borderTop:"1.5px solid #e2e8f0", paddingTop:20 }}>
          <div style={{ fontSize:15, fontWeight:700, color:"var(--navy)", marginBottom:14 }}>🔑 Change Password</div>
          <ChangePasswordForm toast={toast} />
        </div>


        <button
          onClick={handleSave}
          disabled={saving}
          style={{ marginTop:24, padding:"13px 32px", background:"var(--navy)", color:"#fff", border:"none", borderRadius:11, fontFamily:'"Outfit",sans-serif', fontSize:15, fontWeight:700, cursor: saving ? "not-allowed" : "pointer", opacity: saving ? 0.7 : 1, display:"flex", alignItems:"center", gap:8 }}
        >
          {saving ? "Saving…" : "💾 Save Profile"}
        </button>
      </div>
    </div>
  );
}

// ─── EnrollModal ──────────────────────────────────────────────────────────────
function EnrollModal({ subject, db, updateDB, toast, onClose }) {
  const enrolled   = (db.enrollment || {})[subject.id] || [];

  // Group all students by class
  const byClass = {};
  (db.students || []).forEach((s) => {
    if (!byClass[s.class]) byClass[s.class] = [];
    byClass[s.class].push(s);
  });
  const sortedClasses = Object.keys(byClass).sort();

  function toggle(sid) {
    updateDB((d) => {
      if (!d.enrollment) d.enrollment = {};
      const cur = [...(d.enrollment[subject.id] || [])];
      const idx = cur.indexOf(sid);
      if (idx !== -1) cur.splice(idx, 1);
      else cur.push(sid);
      d.enrollment[subject.id] = cur;
      return d;
    });
  }

  function toggleClass(cls) {
    const classIds = byClass[cls].map((s) => s.id);
    const cur      = (db.enrollment || {})[subject.id] || [];
    const allIn    = classIds.every((id) => cur.includes(id));
    updateDB((d) => {
      if (!d.enrollment) d.enrollment = {};
      const existing = [...(d.enrollment[subject.id] || [])];
      d.enrollment[subject.id] = allIn
        ? existing.filter((id) => !classIds.includes(id))
        : [...new Set([...existing, ...classIds])];
      return d;
    });
  }

  function clearAll() {
    updateDB((d) => { if (d.enrollment) delete d.enrollment[subject.id]; return d; });
    toast("✅ Enrollment cleared — subject now open to all eligible students.");
  }

  const STREAM_STYLE = {
    Science:    { bg:"#dbeafe", color:"#1d4ed8" },
    Arts:       { bg:"#d1fae5", color:"#065f46" },
    Commercial: { bg:"#fef3c7", color:"#92400e" },
  };

  return (
    <Modal open={true} title={`👥 Enroll Students — ${subject.name}`} onClose={onClose}>
      <div style={{ padding:"0 0 4px" }}>
        <div style={{ background:"#f0f9ff", border:"1.5px solid #bae6fd", borderRadius:10, padding:"10px 14px", marginBottom:14, fontSize:13, color:"#0c4a6e" }}>
          ℹ️ Tick the students who take <strong>{subject.name}</strong>. Unticked students won't appear in the teacher's score entry. Leave all unticked to allow all eligible students (default).
        </div>
        {db.students.length === 0 ? (
          <p style={{ color:"#94a3b8", fontSize:13 }}>No students added yet.</p>
        ) : (
          <>
            <button onClick={clearAll} style={{ fontSize:12, padding:"5px 12px", borderRadius:8, border:"1.5px solid #e2e8f0", background:"#f8fafc", cursor:"pointer", color:"#64748b", marginBottom:14 }}>
              🔓 Open to all (clear enrollment)
            </button>
            <div style={{ maxHeight:400, overflowY:"auto", display:"flex", flexDirection:"column", gap:14 }}>
              {sortedClasses.map((cls) => {
                const classIds = byClass[cls].map((s) => s.id);
                const cur      = (db.enrollment || {})[subject.id] || [];
                const allIn    = cur.length > 0 && classIds.every((id) => cur.includes(id));
                const someIn   = !allIn && cur.length > 0 && classIds.some((id) => cur.includes(id));
                return (
                  <div key={cls}>
                    <label style={{ display:"flex", alignItems:"center", gap:8, padding:"6px 10px", background:"#0f172a", borderRadius:"8px 8px 0 0", cursor:"pointer" }}>
                      <input type="checkbox" checked={allIn}
                        ref={(el) => { if (el) el.indeterminate = someIn; }}
                        onChange={() => toggleClass(cls)}
                        style={{ accentColor:"#f59e0b", width:15, height:15 }} />
                      <span style={{ fontWeight:700, fontSize:13, color:"#fff" }}>{cls}</span>
                      <span style={{ fontSize:11, color:"#94a3b8", marginLeft:"auto" }}>
                        {cur.length > 0 ? `${classIds.filter((id) => cur.includes(id)).length}/${classIds.length}` : `0/${classIds.length} (open)`}
                      </span>
                    </label>
                    <div style={{ border:"1.5px solid #e2e8f0", borderTop:"none", borderRadius:"0 0 8px 8px", padding:"8px 10px", display:"flex", flexDirection:"column", gap:5 }}>
                      {byClass[cls].map((s) => {
                        const curEnrolled = (db.enrollment || {})[subject.id] || [];
                        const checked = curEnrolled.length > 0 && curEnrolled.includes(s.id);
                        const ss = STREAM_STYLE[s.stream];
                        return (
                          <label key={s.id} style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer", padding:"3px 0" }}>
                            <input type="checkbox" checked={checked} onChange={() => toggle(s.id)}
                              style={{ accentColor:"#0d9488", width:14, height:14 }} />
                            <span style={{ fontSize:13, color: checked ? "#0f172a" : "#64748b", fontWeight: checked ? 600 : 400 }}>
                              {s.name}
                              {ss && <span style={{ marginLeft:6, fontSize:10, padding:"1px 6px", borderRadius:10, fontWeight:700, background:ss.bg, color:ss.color }}>{s.stream}</span>}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <p style={{ fontSize:11, color:"#94a3b8", marginTop:12, textAlign:"center" }}>Changes save instantly. Close when done.</p>
          </>
        )}
      </div>
    </Modal>
  );
}

// ─── PromotionModal ───────────────────────────────────────────────────────────
function PromotionModal({ db, updateDB, toast, termLabel, onClose }) {
  const promotion  = db.promotion || {};
  const byClass    = {};
  (db.students || []).forEach((s) => {
    if (!byClass[s.class]) byClass[s.class] = [];
    byClass[s.class].push(s);
  });
  const sortedClasses = Object.keys(byClass).sort();

  function isPromoted(sid) {
    // Default to true (promoted) unless explicitly set to false
    return promotion[sid] !== false;
  }

  function toggle(sid) {
    updateDB((d) => {
      if (!d.promotion) d.promotion = {};
      d.promotion[sid] = !isPromoted(sid);
      return d;
    });
  }

  function promoteAll(cls) {
    updateDB((d) => {
      if (!d.promotion) d.promotion = {};
      byClass[cls].forEach((s) => { d.promotion[s.id] = true; });
      return d;
    });
  }
  function failAll(cls) {
    updateDB((d) => {
      if (!d.promotion) d.promotion = {};
      byClass[cls].forEach((s) => { d.promotion[s.id] = false; });
      return d;
    });
  }

  function getNextLabel(cls) {
    const m = cls.trim().match(/^(JSS|SSS)\s+(\d+)([A-Za-z]?)$/i);
    if (!m) return "?";
    const sec = m[1].toUpperCase(), num = parseInt(m[2]), suf = m[3] || "";
    if (sec === "JSS") return num < 3 ? `JSS ${num+1}${suf}` : `SSS 1${suf}`;
    return num < 3 ? `SSS ${num+1}${suf}` : "Graduate 🎓";
  }

  const isSSS3 = (cls) => /^SSS\s+3/i.test(cls);

  return (
    <Modal open={true} title="🎓 End-of-Year Promotions" onClose={onClose}>
      <div style={{ padding:"0 0 4px" }}>
        <div style={{ background:"#fef3c7", border:"1.5px solid #f59e0b", borderRadius:10, padding:"10px 14px", marginBottom:14, fontSize:13, color:"#78350f" }}>
          ⚠️ Review promotion decisions below. These take effect when you click <strong>📦 End of Term</strong> for <strong>{termLabel}</strong>. Promoted students automatically move to their next class; others repeat the year.
        </div>
        {db.students.length === 0 ? (
          <p style={{ color:"#94a3b8", fontSize:13 }}>No students yet.</p>
        ) : (
          <div style={{ maxHeight:460, overflowY:"auto", display:"flex", flexDirection:"column", gap:16 }}>
            {sortedClasses.map((cls) => (
              <div key={cls}>
                {/* Class header */}
                <div style={{ display:"flex", alignItems:"center", gap:8, padding:"7px 12px", background:"#0f172a", borderRadius:"8px 8px 0 0" }}>
                  <span style={{ fontWeight:700, fontSize:13, color:"#fff", flex:1 }}>{cls}</span>
                  {!isSSS3(cls) && <span style={{ fontSize:11, color:"#94a3b8" }}>→ {getNextLabel(cls)}</span>}
                  {isSSS3(cls) && <span style={{ fontSize:11, color:"#f59e0b", fontWeight:700 }}>Final Year</span>}
                  <button onClick={() => promoteAll(cls)} style={{ fontSize:11, padding:"2px 8px", borderRadius:6, border:"none", background:"#059669", color:"#fff", cursor:"pointer" }}>All ✓</button>
                  <button onClick={() => failAll(cls)}    style={{ fontSize:11, padding:"2px 8px", borderRadius:6, border:"none", background:"#dc2626", color:"#fff", cursor:"pointer" }}>All ✗</button>
                </div>
                {/* Students */}
                <div style={{ border:"1.5px solid #e2e8f0", borderTop:"none", borderRadius:"0 0 8px 8px", padding:"8px 12px", display:"flex", flexDirection:"column", gap:4 }}>
                  {byClass[cls].map((s) => {
                    const promoted = isPromoted(s.id);
                    return (
                      <div key={s.id} style={{ display:"flex", alignItems:"center", gap:10 }}>
                        <span style={{ flex:1, fontSize:13, color:"#0f172a", fontWeight:500 }}>{s.name}</span>
                        {s.stream && <span style={{ fontSize:10, padding:"1px 6px", borderRadius:10, fontWeight:700,
                          background: s.stream==="Science"?"#dbeafe":s.stream==="Arts"?"#d1fae5":"#fef3c7",
                          color:      s.stream==="Science"?"#1d4ed8":s.stream==="Arts"?"#065f46":"#92400e" }}>{s.stream}</span>}
                        <button onClick={() => toggle(s.id)} style={{
                          padding:"3px 14px", borderRadius:20, border:"none", cursor:"pointer", fontSize:12, fontWeight:700,
                          background: !promoted ? "#dc2626" : isSSS3(cls) ? "#7c3aed" : "#059669",
                          color:"#fff",
                        }}>
                          {!promoted ? "✗ Repeat" : isSSS3(cls) ? "🎓 Graduating" : "✓ Promoted"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
        <div style={{ display:"flex", justifyContent:"flex-end", marginTop:16 }}>
          <Button variant="emerald" onClick={() => { toast("✅ Promotion decisions saved."); onClose(); }}>
            💾 Save Decisions
          </Button>
        </div>
      </div>
    </Modal>
  );
}
