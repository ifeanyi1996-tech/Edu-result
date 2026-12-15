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
      <div style={{ fontSize: 48 }}>{"\uD83D\uDD12"}</div>
      <h2 style={{ margin: "12px 0 8px", color: "#1e293b" }}>Result Unavailable</h2>
      <p style={{ color: "#64748b", fontSize: 14, lineHeight: 1.5 }}>
        This result cannot be shown because school fees are outstanding.
      </p>
      {rows.length > 0 && (
        <div style={{ margin: "14px 0", padding: "10px 16px", background: "#fef2f2", border: "1.5px solid #fca5a5", borderRadius: 10, textAlign: "left" }}>
          {rows.map(([label, amount]) => (
            <div key={label} style={row}><span>{label}</span><strong>{formatNaira(amount)}</strong></div>
          ))}
          {rows.length > 1 && total ? (
            <div style={{ ...row, borderTop: "1.5px solid #fca5a5", marginTop: 6, paddingTop: 8, fontSize: 16, color: "#dc2626" }}>
              <span>Total to pay</span><strong>{formatNaira(total)}</strong>
            </div>
          ) : null}
        </div>
      )}
      {!owed && (
        <p style={{ color: "#991b1b", fontSize: 13, margin: "10px 0" }}>
          The outstanding amount was not stated. Please contact the school.
        </p>
      )}
      <p style={{ color: "#64748b", fontSize: 13, lineHeight: 1.5 }}>
        Please clear the balance or contact the school, and the result will be released.
      </p>
    </div>
  );
}
