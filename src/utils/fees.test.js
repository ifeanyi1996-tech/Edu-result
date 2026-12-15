<<<<<<< HEAD
import { isOwing, owedAmount, parseAmount, formatNaira, feeSummary, feeClasses, feesPrintHtml, parsePhone } from "./fees";
=======
import { isOwing, owedAmount, parseAmount, formatNaira, feeSummary, feeClasses, feesPrintHtml } from "./fees";
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb

describe("parseAmount", () => {
  test.each([
    ["15,000", 15000],
    ["15000", 15000],
    ["\u20A62,500.50", 2500.5],
    ["  7 500 ", 7500],
  ])("%s -> %s", (input, expected) => expect(parseAmount(input)).toBe(expected));

  test.each([[""], ["   "], [null], [undefined]])("blank (%p) means owing with no amount stated", (input) =>
    expect(parseAmount(input)).toBeNull()
  );

  test.each([["abc"], ["-5"], ["0"], ["12.345"], ["1,2x"]])("%s is rejected", (input) =>
    expect(parseAmount(input)).toBeNaN()
  );
});

test("formatNaira groups thousands", () => {
  expect(formatNaira(15000)).toBe("\u20A615,000");
  expect(formatNaira(1250000)).toBe("\u20A61,250,000");
});

describe("isOwing / owedAmount", () => {
  const db = { feesOwing: { a: { amount: 15000 }, b: {}, c: { amount: "2500" } } };
  test("an entry means owing, with or without an amount", () => {
    expect(isOwing(db, "a")).toBe(true);
    expect(isOwing(db, "b")).toBe(true);
    expect(isOwing(db, "z")).toBe(false);
  });
  test("amount is read only when it is a positive number", () => {
    expect(owedAmount(db, "a")).toBe(15000);
    expect(owedAmount(db, "b")).toBeNull();
    expect(owedAmount(db, "c")).toBe(2500);
    expect(owedAmount(db, "z")).toBeNull();
  });
  test("older records without feesOwing never block anyone", () => {
    expect(isOwing({}, "a")).toBe(false);
    expect(isOwing(null, "a")).toBe(false);
  });
});

// ---------- next-term fees + totals ----------

describe("feeSummary", () => {
  const stu = (id, cls) => ({ id, class: cls });
  const mk = (term, extra = {}) => ({
    currentTerm: { term },
    nextTermFees: { "JSS 1": 45000, "JSS 2": 50000, "SSS 3": 70000 },
    promotion: {}, feesOwing: {}, ...extra,
  });

  test("terms 1-2: next-term fee is the student's own class fee", () => {
    const f = feeSummary(mk(1), stu("a", "JSS 1"));
    expect(f).toMatchObject({ nextFee: 45000, total: 45000, owing: false, graduating: false, nextClass: "JSS 1" });
  });
  test("no fee entered for the class: nothing to show", () => {
    expect(feeSummary(mk(1), stu("a", "SSS 1"))).toMatchObject({ nextFee: null, total: null });
  });
  test("third term: a promoted student is charged the NEXT class's fee", () => {
    expect(feeSummary(mk(3), stu("a", "JSS 1")).nextFee).toBe(50000);
  });
  test("third term: a student repeating is charged their own class fee", () => {
    expect(feeSummary(mk(3, { promotion: { a: false } }), stu("a", "JSS 1")).nextFee).toBe(45000);
  });
  test("third term: graduating SSS 3 has no next-term fee", () => {
    expect(feeSummary(mk(3), stu("a", "SSS 3"))).toMatchObject({ graduating: true, nextFee: null, total: null });
  });
  test("SSS 3 in term 1 or 2 is not graduating yet and still pays", () => {
    expect(feeSummary(mk(2), stu("a", "SSS 3"))).toMatchObject({ graduating: false, nextFee: 70000 });
  });
  test("balance + next-term fee are added into one total", () => {
    const f = feeSummary(mk(1, { feesOwing: { a: { amount: 15000 } } }), stu("a", "JSS 1"));
    expect(f).toMatchObject({ owing: true, owed: 15000, nextFee: 45000, total: 60000 });
  });
  test("graduating student who owes: total is just the balance", () => {
    const f = feeSummary(mk(3, { feesOwing: { a: { amount: 10000 } } }), stu("a", "SSS 3"));
    expect(f).toMatchObject({ owing: true, owed: 10000, nextFee: null, total: 10000 });
  });
  test("owing with no amount stated: total cannot be worked out", () => {
    const f = feeSummary(mk(1, { feesOwing: { a: {} } }), stu("a", "JSS 1"));
    expect(f).toMatchObject({ owing: true, owed: null, nextFee: 45000, total: null });
  });
});

test("feeClasses lists current classes and the classes students move into, in order", () => {
  const db = {
    currentTerm: { term: 3 }, promotion: {},
    students: [{ id: "1", class: "JSS 3" }, { id: "2", class: "SSS 3" }, { id: "3", class: "JSS 1" }],
  };
  expect(feeClasses(db)).toEqual(["JSS 1", "JSS 2", "JSS 3", "SSS 1", "SSS 3"]);
});

describe("feesPrintHtml (printed slip)", () => {
  test("next-term fee only", () => {
    expect(feesPrintHtml({ owing: false, nextFee: 45000 })).toContain("Next Term School Fees: &#8358;45,000");
  });
  test("nothing for a graduating student or when no fee is set", () => {
    expect(feesPrintHtml({ owing: false, nextFee: null, graduating: true })).toBe("");
    expect(feesPrintHtml({ owing: false, nextFee: null })).toBe("");
  });
  test("owing: balance, next-term fee and total payable", () => {
    const html = feesPrintHtml({ owing: true, owed: 15000, nextFee: 45000, total: 60000 });
    expect(html).toContain("Outstanding balance: &#8358;15,000");
    expect(html).toContain("Next term fees: &#8358;45,000");
    expect(html).toContain("Total payable: &#8358;60,000");
  });
});
<<<<<<< HEAD

describe("parsePhone", () => {
  test.each([["0801 234 5678", "08012345678"], ["+234 (801) 234-5678", "+2348012345678"], ["0803-111-2222", "08031112222"]])(
    "%s -> %s", (input, expected) => expect(parsePhone(input)).toBe(expected));
  test.each([[""], ["  "], [null], [undefined]])("blank (%p) means no number", (input) => expect(parsePhone(input)).toBe(""));
  test.each([["call me"], ["123"], ["080123abc45"], ["javascript:alert(1)"], ["0801234567890123456"]])(
    "%s is rejected", (input) => expect(parsePhone(input)).toBeNull());
});
=======
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
