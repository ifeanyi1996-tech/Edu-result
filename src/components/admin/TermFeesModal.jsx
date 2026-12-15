import React, { useState } from "react";
import Modal from "../common/Modal";
import Input from "../common/Input";
import Button from "../common/Button";
import { parseAmount, parsePhone, feeClasses } from "../../utils/fees";

// Fee settings: what a student in each class pays next term (blank = no fee
// shown), and the school phone number parents can tap when a result is withheld.
export default function TermFeesModal({ db, onSave, onClose }) {
  const classes = feeClasses(db);
  const saved   = db.nextTermFees || {};
  const [values, setValues] = useState(() => {
    const v = {};
    classes.forEach((c) => { v[c] = saved[c] ? String(saved[c]) : ""; });
    return v;
  });
  const [phone, setPhone]   = useState(db.schoolPhone || "");
  const [errors, setErrors] = useState({});

  function save() {
    const next = { ...saved };
    const errs = {};
    classes.forEach((c) => {
      const amount = parseAmount(values[c]);
      if (Number.isNaN(amount)) errs[c] = "Enter a number, e.g. 45000.";
      else if (amount === null) delete next[c];
      else next[c] = amount;
    });
    const cleanPhone = parsePhone(phone);
    if (cleanPhone === null) errs.phone = "Enter digits only, e.g. 08012345678.";
    if (Object.keys(errs).length) { setErrors(errs); return; }
    onSave({ fees: next, phone: cleanPhone });
  }

  return (
    <Modal open={true} onClose={onClose} title={"Fee Settings"}>
      <div style={{ padding: "0 0 4px" }}>
        <p style={{ fontSize: 13, color: "#64748b", marginBottom: 12, lineHeight: 1.5 }}>
          Enter what a student in each class pays next term. At the end of the year, promoted
          students are charged the fee of the class they move into, and graduating SSS 3 students
          are shown no fee. Fees stay until you change them.
        </p>
        {classes.length === 0 ? (
          <p style={{ fontSize: 13, color: "#94a3b8" }}>Add students first, then set their fees.</p>
        ) : (
          <div style={{ maxHeight: 300, overflowY: "auto", paddingRight: 4 }}>
            {classes.map((c) => (
              <Input
                key={c}
                label={c + " (\u20A6)"}
                value={values[c]}
                inputMode="numeric"
                placeholder="e.g. 45000"
                error={errors[c]}
                onChange={(e) => { setValues((p) => ({ ...p, [c]: e.target.value })); setErrors((p) => ({ ...p, [c]: "" })); }}
              />
            ))}
          </div>
        )}
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1.5px solid #e2e8f0" }}>
          <Input
            label="School phone number for parents"
            value={phone}
            inputMode="tel"
            placeholder="e.g. 08012345678"
            error={errors.phone}
            onChange={(e) => { setPhone(e.target.value); setErrors((p) => ({ ...p, phone: "" })); }}
          />
          <p style={{ fontSize: 12, color: "#94a3b8", margin: "4px 0 0" }}>
            Shown as a Call the school button to parents whose result is not released online.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18 }}>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="emerald" onClick={save}>Save settings</Button>
        </div>
      </div>
    </Modal>
  );
}
