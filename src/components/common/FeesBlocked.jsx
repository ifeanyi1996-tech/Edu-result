import React, { useState } from "react";
import { formatNaira, parsePhone } from "../../utils/fees";

// Shown to a parent instead of the result while fees are outstanding.
//
// By default it says nothing about money (not even the word "fees"), because
// the parent may be using someone else's phone. The details only appear if the
// parent taps "Show details". `summary` comes from feeSummary(); `phone` is the
// school's number, shown as a tap-to-call link.
export default function FeesBlocked({ summary, phone }) {
  const [shown, setShown] = useState(false);
  const { owed, nextFee, total } = summary || {};
  const tel = parsePhone(phone);

  const rows = [];
  if (owed)    rows.push(["Outstanding balance", owed]);
  if (nextFee) rows.push(["Next term school fees", nextFee]);

  const row = { display: "flex", justifyContent: "space-between", gap: 12, padding: "4px 0", fontSize: 14, color: "#1e293b" };

  return (
    <div style={{ textAlign: "center", maxWidth: 340, margin: "0 auto" }}>
      <div style={{ fontSize: 48 }}>{"\uD83C\uDFEB"}</div>
      <h2 style={{ margin: "12px 0 8px", color: "#1e293b" }}>Result not available online</h2>
      <p style={{ color: "#64748b", fontSize: 14, lineHeight: 1.5 }}>
        Please visit the school office for your child&apos;s result.
      </p>

      {tel ? (
        <a
          href={"tel:" + tel}
          style={{ display: "block", margin: "16px auto 0", padding: "11px 18px", background: "#0d9488", color: "#fff", borderRadius: 10, fontWeight: 700, textDecoration: "none", fontSize: 15, maxWidth: 260 }}
        >
          Call the school: {phone}
        </a>
      ) : null}

      <button
        onClick={() => setShown((s) => !s)}
        style={{ background: "none", border: "none", color: "#64748b", textDecoration: "underline", cursor: "pointer", fontFamily: "inherit", fontSize: 13, marginTop: 16 }}
      >
        {shown ? "Hide details" : "Show details"}
      </button>

      {shown && (
        <div style={{ marginTop: 10, padding: "10px 16px", background: "#fef2f2", border: "1.5px solid #fca5a5", borderRadius: 10, textAlign: "left" }}>
          {rows.map(([label, amount]) => (
            <div key={label} style={row}><span>{label}</span><strong>{formatNaira(amount)}</strong></div>
          ))}
          {rows.length > 1 && total ? (
            <div style={{ ...row, borderTop: "1.5px solid #fca5a5", marginTop: 6, paddingTop: 8, fontSize: 16, color: "#dc2626" }}>
              <span>Total to pay</span><strong>{formatNaira(total)}</strong>
            </div>
          ) : null}
          {!owed && (
            <p style={{ color: "#991b1b", fontSize: 13, margin: "6px 0" }}>
              The outstanding amount was not stated. Please ask at the school office.
            </p>
          )}
          <p style={{ color: "#64748b", fontSize: 12, margin: "8px 0 2px", lineHeight: 1.5 }}>
            Please clear the balance at the school office and the result will be released.
          </p>
        </div>
      )}
    </div>
  );
}
