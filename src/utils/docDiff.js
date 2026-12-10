// ─── docDiff ──────────────────────────────────────────────────────────────────
// Pure helpers (no Firebase, no React) for sending ONLY what changed.
//
//   diffDocs(prev, next)  -> list of field-level operations
//   applyOps(base, ops)   -> base with those operations applied (what Firestore
//                            does on the server; also used to show unsent edits)
//   groupOps(ops, max)    -> consecutive groups whose paths never overlap, so
//                            each group can go out as one updateDoc() call
//
// An operation is { path: ["scores", "<studentId>", "<subjectId>", "t1"], value }
// or { path: [...], del: true }. Arrays are treated as single values.

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));

export function deepEqual(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => has(b, k) && deepEqual(a[k], b[k]));
}

function walk(a, b, path, ops) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);

  // A Firestore field path cannot contain an empty segment, so when a map has
  // an empty key we replace that whole map instead of going deeper.
  if (path.length > 0 && keys.has("")) {
    ops.push({ path, value: clone(b) });
    return;
  }

  keys.forEach((k) => {
    if (k === "") return; // cannot be addressed at the top level
    const p = path.concat(k);
    const inA = has(a, k);
    const inB = has(b, k) && b[k] !== undefined;

    if (!inB) { if (inA) ops.push({ path: p, del: true }); return; }
    if (!inA) {
      // A brand-new map is sent field by field (not as one block) so that two
      // people creating different parts of it at the same time do not collide.
      if (isPlainObject(b[k]) && Object.keys(b[k]).length > 0) walk({}, b[k], p, ops);
      else ops.push({ path: p, value: clone(b[k]) });
      return;
    }

    if (isPlainObject(a[k]) && isPlainObject(b[k])) { walk(a[k], b[k], p, ops); return; }
    if (!deepEqual(a[k], b[k])) ops.push({ path: p, value: clone(b[k]) });
  });
}

export function diffDocs(prev, next) {
  const ops = [];
  walk(prev || {}, next || {}, [], ops);
  return ops;
}

export function applyOps(base, ops) {
  const out = clone(base || {});
  ops.forEach((op) => {
    let node = out;
    for (let i = 0; i < op.path.length - 1; i++) {
      const k = op.path[i];
      if (!isPlainObject(node[k])) {
        if (op.del) return;
        node[k] = {};
      }
      node = node[k];
    }
    const last = op.path[op.path.length - 1];
    if (op.del) delete node[last];
    else node[last] = clone(op.value);
  });
  return out;
}

const overlaps = (p, q) => {
  const n = Math.min(p.length, q.length);
  for (let i = 0; i < n; i++) if (p[i] !== q[i]) return false;
  return true; // equal, or one is a parent of the other
};

export function groupOps(ops, max = 100) {
  const groups = [];
  let cur = [];
  ops.forEach((op) => {
    if (cur.length >= max || cur.some((o) => overlaps(o.path, op.path))) {
      groups.push(cur);
      cur = [];
    }
    cur.push(op);
  });
  if (cur.length) groups.push(cur);
  return groups;
}
