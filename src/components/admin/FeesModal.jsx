import React, { useState } from "react";
import Modal from "../common/Modal";
import Input from "../common/Input";
import Button from "../common/Button";
import { parseAmount, formatNaira } from "../../utils/fees";

// Mark a student as owing fees (with an optional amount) or clear the mark.
export default function FeesModal({ student, entry, onSave, onClear, onClose }) {
  const owing = !!entry;
  const [text, setText] = useState(entry && entry.amount ? String(entry.amount) : "");
  const [err, setErr]   = useState("");

  function save() {
    const amount = parseAmount(text);
    if (Number.isNaN(amount)) { setErr("Enter the amount as a number, e.g. 15000."); return; }
    onSave(amount); // null when left blank
  }

  return (
    <Modal open={true} onClose={onClose} title={"Fees - " + student.name}>
      <div style={{ padding: "0 0 4px" }}>
        <p style={{ fontSize: 13, color: "#64748b", marginBottom: 14 }}>
          {owing
            ? "This student is marked as owing" + (entry.amount ? " " + formatNaira(entry.amount) : "") + ". The parent cannot open the result online until you clear it."
            : "While a student is marked as owing, the parent cannot open the result online."}
        </p>
        <Input
          label={"Amount owed (\u20A6) - optional"}
          value={text}
          inputMode="numeric"
          placeholder="e.g. 15000"
          error={err}
          onChange={(e) => { setText(e.target.value); setErr(""); }}
        />
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 18 }}>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          {owing && <Button variant="emerald" onClick={onClear}>Fees paid - clear</Button>}
          <Button variant="red" onClick={save}>{owing ? "Update" : "Mark as owing"}</Button>
        </div>
      </div>
    </Modal>
  );
}
