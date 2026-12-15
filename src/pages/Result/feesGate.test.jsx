import React, { act } from "react";
import { createRoot } from "react-dom/client";

jest.mock("../../utils/db", () => ({ syncFromFirestore: jest.fn() }));
jest.mock("../../firebase", () => ({ firestore: {} }));
jest.mock("firebase/firestore", () => ({
  doc: (...a) => ({ path: a.slice(1).join("/") }),
  getDoc: jest.fn(),
}));

import { syncFromFirestore } from "../../utils/db";
import { getDoc } from "firebase/firestore";
import StudentLookupPage from "./StudentLookupPage";
import StudentResultPage from "./StudentResultPage";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const NAIRA = "\u20A6";

<<<<<<< HEAD
const makeDb = ({ feesOwing = {}, term = 1, promotion = {}, phone = "", fees = { "JSS 1": 45000, "JSS 2": 50000, "SSS 3": 70000 } } = {}) => ({
=======
const makeDb = ({ feesOwing = {}, term = 1, promotion = {}, fees = { "JSS 1": 45000, "JSS 2": 50000, "SSS 3": 70000 } } = {}) => ({
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
  locked: true,
  students: [
    { id: "s1", name: "Ada Owing", class: "JSS 1" },
    { id: "s2", name: "Bola Paid", class: "JSS 1" },
    { id: "s3", name: "Cee Senior", class: "SSS 3" },
  ],
  studentInfo: { s1: { admNo: "FP/001" }, s2: { admNo: "FP/002" }, s3: { admNo: "FP/003" } },
  passCodes: {},
  subjects: [], scores: {}, affective: {}, staffComments: {}, teacherComments: {},
  roles: {}, attendance: {}, teacherSignatures: {}, gradeConfig: [],
  currentTerm: { term, year: "2026/2027" },
<<<<<<< HEAD
  promotion, feesOwing, nextTermFees: fees, schoolPhone: phone,
=======
  promotion, feesOwing, nextTermFees: fees,
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
});

let container;
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await Promise.resolve(); }); };
async function mount(el) {
  container = document.createElement("div");
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(el); });
  await flush();
}
async function type(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  await act(async () => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function lookup(db, code) {
  syncFromFirestore.mockResolvedValue(db);
  await mount(<StudentLookupPage schoolId="school1" />);
  await type(container.querySelector("input"), code);
  await act(async () => { container.querySelector("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await flush();
}
async function openResult(db, studentId) {
  getDoc.mockImplementation(async (ref) =>
    ref.path.startsWith("schoolData") ? { exists: () => true, data: () => db } : { exists: () => false });
  await mount(<StudentResultPage schoolId="school1" studentId={studentId} />);
}
const text = () => container.textContent;
<<<<<<< HEAD
const click = (el) => act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });

// The default screen must reveal nothing about money, even to someone glancing at the phone.
const MONEY_WORDS = /fee|owing|outstanding|balance|payment|total|\u20A6/i;
function expectNeutral() {
  expect(text()).toContain("Result not available online");
  expect(text()).toContain("Please visit the school office");
  expect(text()).not.toMatch(MONEY_WORDS);
}
=======
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
const button = (label) => [...container.querySelectorAll("button")].find((b) => b.textContent.includes(label));

const realLocation = window.location;
beforeEach(() => {
  delete window.location;
  window.location = { origin: "http://x", pathname: "/", replace: jest.fn() };
});
afterEach(() => {
  window.location = realLocation;
  document.body.innerHTML = "";
  jest.clearAllMocks();
});

describe("parent lookup page - fees outstanding", () => {
<<<<<<< HEAD
  test("owing student is NOT released and the screen says nothing about money or the child", async () => {
    await lookup(makeDb({ feesOwing: { s1: { amount: 15000 } } }), "FP/001");
    expect(window.location.replace).not.toHaveBeenCalled();
    expectNeutral();
    expect(text()).not.toContain("Ada Owing");
  });

  test("Show details reveals balance + next-term fee = total; Hide details hides it again", async () => {
    await lookup(makeDb({ feesOwing: { s1: { amount: 15000 } } }), "FP/001");
    await click(button("Show details"));
    expect(text()).toContain("Outstanding balance" + NAIRA + "15,000");
    expect(text()).toContain("Next term school fees" + NAIRA + "45,000");
    expect(text()).toContain("Total to pay" + NAIRA + "60,000");
    await click(button("Hide details"));
    expectNeutral();
  });

  test("owing with no amount stated: details say so and show no total", async () => {
    await lookup(makeDb({ feesOwing: { s1: {} } }), "FP/001");
    expectNeutral();
    await click(button("Show details"));
=======
  test("owing student is NOT released; sees balance + next-term fee = total", async () => {
    await lookup(makeDb({ feesOwing: { s1: { amount: 15000 } } }), "FP/001");
    expect(window.location.replace).not.toHaveBeenCalled();
    expect(text()).toContain("Result Unavailable");
    expect(text()).toContain("Outstanding balance" + NAIRA + "15,000");
    expect(text()).toContain("Next term school fees" + NAIRA + "45,000");
    expect(text()).toContain("Total to pay" + NAIRA + "60,000");
  });

  test("owing with no amount stated: no total, still shows the next-term fee", async () => {
    await lookup(makeDb({ feesOwing: { s1: {} } }), "FP/001");
    expect(window.location.replace).not.toHaveBeenCalled();
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
    expect(text()).toContain("not stated");
    expect(text()).toContain(NAIRA + "45,000");
    expect(text()).not.toContain("Total to pay");
  });

<<<<<<< HEAD
  test("graduating SSS 3 student who owes: details show only the balance", async () => {
    await lookup(makeDb({ term: 3, feesOwing: { s3: { amount: 10000 } } }), "FP/003");
    await click(button("Show details"));
=======
  test("graduating SSS 3 student who owes sees only the balance, no next-term fee", async () => {
    await lookup(makeDb({ term: 3, feesOwing: { s3: { amount: 10000 } } }), "FP/003");
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
    expect(text()).toContain(NAIRA + "10,000");
    expect(text()).not.toContain("Next term school fees");
    expect(text()).not.toContain(NAIRA + "70,000");
    expect(text()).not.toContain("Total to pay");
  });

  test("third term: promoted student who owes is quoted the NEXT class's fee", async () => {
    await lookup(makeDb({ term: 3, feesOwing: { s1: { amount: 5000 } } }), "FP/001");
<<<<<<< HEAD
    await click(button("Show details"));
=======
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
    expect(text()).toContain("Next term school fees" + NAIRA + "50,000");
    expect(text()).toContain("Total to pay" + NAIRA + "55,000");
  });

<<<<<<< HEAD
  test("school phone number appears as a tap-to-call link, still without any money words", async () => {
    await lookup(makeDb({ feesOwing: { s1: { amount: 15000 } }, phone: "0801 234 5678" }), "FP/001");
    const link = container.querySelector('a[href^="tel:"]');
    expect(link.getAttribute("href")).toBe("tel:08012345678");
    expect(link.textContent).toContain("Call the school");
    expectNeutral();
  });

  test("no phone set, or an invalid one: no call link", async () => {
    await lookup(makeDb({ feesOwing: { s1: { amount: 15000 } } }), "FP/001");
    expect(container.querySelector('a[href^="tel:"]')).toBeNull();
    document.body.innerHTML = "";
    await lookup(makeDb({ feesOwing: { s1: { amount: 15000 } }, phone: "javascript:alert(1)" }), "FP/001");
    expect(container.querySelector("a")).toBeNull();
  });

  test("a student who has paid goes straight to their result", async () => {
    await lookup(makeDb({ feesOwing: { s1: { amount: 15000 } } }), "FP/002");
    expect(window.location.replace.mock.calls[0][0]).toContain("result=s2");
    expect(text()).not.toContain("Result not available");
=======
  test("a student who has paid goes straight to their result", async () => {
    await lookup(makeDb({ feesOwing: { s1: { amount: 15000 } } }), "FP/002");
    expect(window.location.replace.mock.calls[0][0]).toContain("result=s2");
    expect(text()).not.toContain("Result Unavailable");
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
  });

  test("Back returns to the form", async () => {
    await lookup(makeDb({ feesOwing: { s1: { amount: 15000 } } }), "FP/001");
<<<<<<< HEAD
    await click(button("Back"));
    expect(container.querySelector("input")).not.toBeNull();
    expect(text()).not.toContain("Result not available");
=======
    await act(async () => { button("Back").dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(container.querySelector("input")).not.toBeNull();
    expect(text()).not.toContain("Result Unavailable");
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
  });
});

describe("direct result link", () => {
<<<<<<< HEAD
  test("an owing student's link shows the neutral screen, not the result, and no Save button", async () => {
    await openResult(makeDb({ feesOwing: { s1: { amount: 15000 } }, phone: "08012345678" }), "s1");
    expectNeutral();
    expect(text()).not.toContain("Ada Owing");
    expect(button("Save as PDF")).toBeUndefined();
    expect(container.querySelector('a[href="tel:08012345678"]')).not.toBeNull();
    await click(button("Show details"));
    expect(text()).toContain("Total to pay" + NAIRA + "60,000");
=======
  test("an owing student's link shows the notice with the total, not the result", async () => {
    await openResult(makeDb({ feesOwing: { s1: { amount: 15000 } } }), "s1");
    expect(text()).toContain("Result Unavailable");
    expect(text()).toContain("Total to pay" + NAIRA + "60,000");
    expect(text()).not.toContain("Ada Owing");
    expect(button("Save as PDF")).toBeUndefined();
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
  });

  test("a paid student sees the result and the next-term fee", async () => {
    await openResult(makeDb({ feesOwing: { s1: { amount: 15000 } } }), "s2");
    expect(text()).toContain("Bola Paid");
    expect(text()).toContain("Next Term School Fees: " + NAIRA + "45,000");
  });

  test("no fee entered for the class: no fee line", async () => {
    await openResult(makeDb({ fees: {} }), "s2");
    expect(text()).toContain("Bola Paid");
    expect(text()).not.toContain("Next Term School Fees");
  });

  test("terms 1-2: SSS 3 pays next term (not graduating yet)", async () => {
    await openResult(makeDb({ term: 2 }), "s3");
    expect(text()).toContain("Next Term School Fees: " + NAIRA + "70,000");
  });

  test("third term: SSS 3 is graduating, so no fee line", async () => {
    await openResult(makeDb({ term: 3 }), "s3");
    expect(text()).toContain("Cee Senior");
    expect(text()).not.toContain("Next Term School Fees");
  });

  test("third term: promoted student is shown the next class's fee; repeater keeps own class fee", async () => {
    await openResult(makeDb({ term: 3 }), "s2");
    expect(text()).toContain("Next Term School Fees: " + NAIRA + "50,000");
    document.body.innerHTML = "";
    await openResult(makeDb({ term: 3, promotion: { s2: false } }), "s2");
    expect(text()).toContain("Next Term School Fees: " + NAIRA + "45,000");
  });

  test("promotion line: untouched = PROMOTED in Third Term, Repeat = NOT PROMOTED, blank before Third Term", async () => {
    await openResult(makeDb({ term: 3 }), "s2");
    expect(text()).toContain("PROMOTED");
    expect(text()).not.toContain("NOT PROMOTED");
    document.body.innerHTML = "";
    await openResult(makeDb({ term: 3, promotion: { s2: false } }), "s2");
    expect(text()).toContain("NOT PROMOTED");
    document.body.innerHTML = "";
    await openResult(makeDb({ term: 1 }), "s2");
    expect(text()).not.toContain("PROMOTED");
  });
});

describe("Save as PDF button", () => {
  test("opens the print screen with a sensible file name, then restores the page title", async () => {
    await openResult(makeDb(), "s2");
    let titleAtPrint = null;
    window.print = jest.fn(() => { titleAtPrint = document.title; });
    document.title = "EduResult";
    await act(async () => { button("Save as PDF").dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(window.print).toHaveBeenCalledTimes(1);
    expect(titleAtPrint).toBe("Result - Bola Paid - First Term 2026-2027");
    window.dispatchEvent(new Event("afterprint"));
    expect(document.title).toBe("EduResult");
  });

  test("the button and its hint are hidden when printing, and the page is set to A4", async () => {
    await openResult(makeDb(), "s2");
    expect(container.querySelector(".no-print")).not.toBeNull();
    expect(container.querySelector("style").textContent).toMatch(/\.no-print\s*\{\s*display:\s*none\s*!important/);
    expect(container.querySelector("style").textContent).toContain("A4 portrait");
  });
});
