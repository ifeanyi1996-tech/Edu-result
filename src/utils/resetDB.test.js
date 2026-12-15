jest.mock("../firebase", () => ({ firestore: {} }));
jest.mock("firebase/firestore", () => ({}));
import { buildResetDB } from "./db";

const base = (term, promotion = {}) => ({
  currentTerm: { term, year: "2026/2027" },
  students: [
    { id: "a", name: "A", class: "JSS 1" },
    { id: "b", name: "B", class: "JSS 1" },
    { id: "c", name: "C", class: "JSS 3" },
    { id: "g", name: "G", class: "SSS 3" },
    { id: "r", name: "R", class: "SSS 3" },
    { id: "n", name: "N", class: "Nursery 2" },
  ],
  studentInfo: {}, promotion,
  scores: { a: { math: { t1: 5 } } },
  feesOwing: { a: { amount: 15000 } },
  nextTermFees: { "JSS 2": 45000 },
  teacherSignatures: { t1: "sig" },
});
const classes = (r) => Object.fromEntries(r.students.map((s) => [s.id, s.class]));

describe("End of Term in Third Term", () => {
  test("everyone moves up unless marked Repeat, even if Promotions was never opened", () => {
    const r = buildResetDB(base(3, {}));
    expect(classes(r)).toEqual({ a: "JSS 2", b: "JSS 2", c: "SSS 1", n: "Nursery 2" });
  });
  test("untouched SSS 3 students graduate and leave the list", () => {
    const r = buildResetDB(base(3, {}));
    expect(r.students.find((s) => s.id === "g")).toBeUndefined();
    expect(r.students.find((s) => s.id === "r")).toBeUndefined();
  });
  test("students marked Repeat stay, including SSS 3", () => {
    const r = buildResetDB(base(3, { b: false, r: false }));
    expect(classes(r)).toEqual({ a: "JSS 2", b: "JSS 1", c: "SSS 1", r: "SSS 3", n: "Nursery 2" });
  });
  test("a class name in an unknown format does not move", () => {
    expect(classes(buildResetDB(base(3))).n).toBe("Nursery 2");
  });
  test("the term rolls over to Term 1 of the next year", () => {
    expect(buildResetDB(base(3)).currentTerm).toEqual({ term: 1, year: "2027/2028" });
  });
});

describe("End of Term in Terms 1 and 2", () => {
  test.each([1, 2])("term %s: nobody changes class", (term) => {
    const r = buildResetDB(base(term, {}));
    expect(classes(r)).toEqual({ a: "JSS 1", b: "JSS 1", c: "JSS 3", g: "SSS 3", r: "SSS 3", n: "Nursery 2" });
    expect(r.currentTerm.term).toBe(term + 1);
  });
});

test("scores are cleared; fees owing, next-term fees and signatures are kept", () => {
  const r = buildResetDB(base(3));
  expect(r.scores).toEqual({});
  expect(r.promotion).toEqual({});
  expect(r.feesOwing).toEqual({ a: { amount: 15000 } });
  expect(r.nextTermFees).toEqual({ "JSS 2": 45000 });
  expect(r.teacherSignatures).toEqual({ t1: "sig" });
});
