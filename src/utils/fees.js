// Fees helpers, shared by the admin screens, result slips and parent pages.
//   db.feesOwing[studentId]  = { amount }   balance carried from earlier terms
//   db.nextTermFees[class]   = 45000        what a student in that class pays next term
// A student is "owing" while a feesOwing entry exists; it stays until cleared.

import { nextTermClass } from "./promotion";

export function isOwing(db, studentId) {
  return !!(db && db.feesOwing && db.feesOwing[studentId]);
}

export function owedAmount(db, studentId) {
  const entry = db && db.feesOwing && db.feesOwing[studentId];
  const n = entry ? Number(entry.amount) : 0;
  return n > 0 ? n : null;
}

// "15,000" -> 15000   "" -> null (no amount stated)   "abc" / "-5" -> NaN
export function parseAmount(text) {
  const t = String(text == null ? "" : text).replace(/[,\s\u20A6]/g, "");
  if (t === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
  const n = Number(t);
  return n > 0 ? n : NaN;
}

export function formatNaira(n) {
  return "\u20A6" + Number(n).toLocaleString("en-US");
}

// What this student's parent should be told about fees.
//   graduating : leaving the school, so no next-term fee
//   nextFee    : fee for the class they will be in next term (null if not set)
//   owed       : balance still owing (null if none or amount not stated)
//   total      : balance + next-term fee (null when it cannot be worked out)
export function feeSummary(db, student) {
  const nextClass  = nextTermClass(db, student);
  const graduating = nextClass === null;
  const fee        = !graduating && db && db.nextTermFees ? Number(db.nextTermFees[nextClass]) : 0;
  const nextFee    = fee > 0 ? fee : null;
  const owing      = isOwing(db, student.id);
  const owed       = owedAmount(db, student.id);

  let total = null;
  if (owing) { if (owed) total = owed + (nextFee || 0); }
  else if (nextFee) total = nextFee;

  return { graduating, nextClass, nextFee, owing, owed, total };
}

// Every class that needs a fee: current classes plus the classes students move into.
export function feeClasses(db) {
  const set = new Set();
  ((db && db.students) || []).forEach((s) => {
    if (s.class) set.add(s.class);
    const next = nextTermClass(db, s);
    if (next) set.add(next);
  });
  return [...set].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
}

// HTML for the printed result slip (numbers only, so nothing needs escaping).
const htmlNaira = (n) => "&#8358;" + Number(n).toLocaleString("en-US");
export function feesPrintHtml(f) {
  if (!f) return "";
  const box = (inner) => '<div style="text-align:center;font-size:11px;margin:6px 0 2px;">' + inner + "</div>";
  if (!f.owing) return f.nextFee ? box("<strong>Next Term School Fees: " + htmlNaira(f.nextFee) + "</strong>") : "";
  const parts = [f.owed ? "Outstanding balance: " + htmlNaira(f.owed) : "Outstanding fees: please see the school office"];
  if (f.nextFee) parts.push("Next term fees: " + htmlNaira(f.nextFee));
  if (f.owed && f.nextFee) parts.push("<strong>Total payable: " + htmlNaira(f.total) + "</strong>");
  return box(parts.join(" &nbsp;|&nbsp; "));
}
<<<<<<< HEAD

// Phone number for the "Call the school" link.
// "0801 234 5678" -> "08012345678"   "" -> ""   invalid -> null
export function parsePhone(text) {
  const t = String(text == null ? "" : text).replace(/[\s()-]/g, "");
  if (t === "") return "";
  return /^\+?\d{7,15}$/.test(t) ? t : null;
}
=======
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
