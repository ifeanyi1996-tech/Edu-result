// Promotion rules shared by End of Term, the result slips and next-term fees.
// Pure: no Firebase, no React.

// "JSS 1" -> "JSS 2", "JSS 3" -> "SSS 1", "SSS 2A" -> "SSS 3A".
// "SSS 3" -> null (graduates). Any other class name is returned unchanged.
export function getNextClass(cls) {
  if (!cls) return cls;
  const m = String(cls).trim().match(/^(JSS|SSS)\s+(\d+)([A-Za-z]?)$/i);
  if (!m) return cls;
  const section = m[1].toUpperCase();
  const num     = parseInt(m[2], 10);
  const suffix  = m[3] || "";
  if (section === "JSS") return num < 3 ? "JSS " + (num + 1) + suffix : "SSS 1" + suffix;
  return num < 3 ? "SSS " + (num + 1) + suffix : null;
}

// A student is promoted unless the admin marked them Repeat (this matches
// what the Promotions screen shows for a student nobody touched).
export function isPromoted(db, studentId) {
  return !(db && db.promotion && db.promotion[studentId] === false);
}

// The class the student will be in next term. null means they are graduating.
// The class only changes at the end of the year (Third Term).
export function nextTermClass(db, student) {
  const term = db && db.currentTerm && db.currentTerm.term;
  if (term !== 3 || !isPromoted(db, student.id)) return student.class;
  return getNextClass(student.class);
}

// Text for the "Promoted / Not Promoted" line. Only meaningful in Third Term.
export function promotionLabel(db, studentId) {
  const term = db && db.currentTerm && db.currentTerm.term;
  if (term !== 3) return null;
  return isPromoted(db, studentId) ? "PROMOTED" : "NOT PROMOTED";
}
