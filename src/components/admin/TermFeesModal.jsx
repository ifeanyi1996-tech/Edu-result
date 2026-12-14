import React, { useState } from "react";
import Modal from "../common/Modal";
import Input from "../common/Input";
import Button from "../common/Button";
import { parseAmount, feeClasses } from "../../utils/fees";

// Enter what a student in each class pays next term. Blank = no fee shown.
export default function TermFeesModal({ db, onSave, onClose }) {
  const classes = feeClasses(db);
  const saved   = db.nextTermFees || {};
  const [values, setValues] = useState(() => {
    const v = {};
    classes.forEach((c) => { v[c] = saved[c] ? String(saved[c]) : ""; });
    return v;
  });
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
    if (Object.keys(errs).length) { setErrors(errs); return; }
    onSave(next);
  }

  return (
    <Modal open={true} onClose={onClose} title={"Next Term School Fees"}>
      <div style={{ padding: "0 0 4px" }}>
        <p style={{ fontSize: 13, color: "#64748b", marginBottom: 12, lineHeight: 1.5 }}>
          Enter what a student in each class pays next term. At the end of the year, promoted
          students are charged the fee of the class they move into, and graduating SSS 3 students
          are shown no fee. Fees stay until you change them.
        </p>
        {classes.length === 0 ? (
          <p style={{ fontSize: 13, color: "#94a3b8" }}>Add students first, then set their fees.</p>
        ) : (
          <div style={{ maxHeight: 360, overflowY: "auto", paddingRight: 4 }}>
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
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18 }}>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="emerald" onClick={save}>Save fees</Button>
        </div>
      </div>
    </Modal>
  );
}
