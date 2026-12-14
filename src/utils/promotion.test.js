import { getNextClass, isPromoted, nextTermClass, promotionLabel } from "./promotion";

test.each([
  ["JSS 1", "JSS 2"], ["JSS 3", "SSS 1"], ["SSS 1", "SSS 2"], ["SSS 2A", "SSS 3A"],
  ["jss 2", "JSS 3"], ["SSS 3", null], ["SSS 3B", null], ["Nursery 2", "Nursery 2"],
])("getNextClass(%s) -> %s", (cls, expected) => expect(getNextClass(cls)).toBe(expected));

test("only an explicit Repeat stops a student being promoted", () => {
  const db = { promotion: { a: false, b: true } };
  expect(isPromoted(db, "a")).toBe(false);
  expect(isPromoted(db, "b")).toBe(true);
  expect(isPromoted(db, "untouched")).toBe(true);
  expect(isPromoted({}, "x")).toBe(true);
});

describe("nextTermClass", () => {
  const stu = (cls) => ({ id: "s", class: cls });
  const at = (term, promotion = {}) => ({ currentTerm: { term }, promotion });

  test("terms 1 and 2: same class", () => {
    expect(nextTermClass(at(1), stu("JSS 1"))).toBe("JSS 1");
    expect(nextTermClass(at(2), stu("SSS 3"))).toBe("SSS 3");
  });
  test("term 3: promoted students move up, untouched count as promoted", () => {
    expect(nextTermClass(at(3), stu("JSS 1"))).toBe("JSS 2");
    expect(nextTermClass(at(3), stu("JSS 3"))).toBe("SSS 1");
  });
  test("term 3: a student marked Repeat stays", () => {
    expect(nextTermClass(at(3, { s: false }), stu("JSS 1"))).toBe("JSS 1");
    expect(nextTermClass(at(3, { s: false }), stu("SSS 3"))).toBe("SSS 3");
  });
  test("term 3: SSS 3 graduates (null)", () => {
    expect(nextTermClass(at(3), stu("SSS 3"))).toBeNull();
  });
});

test("promotionLabel shows a decision only in Third Term", () => {
  expect(promotionLabel({ currentTerm: { term: 1 }, promotion: {} }, "a")).toBeNull();
  expect(promotionLabel({ currentTerm: { term: 3 }, promotion: {} }, "a")).toBe("PROMOTED");
  expect(promotionLabel({ currentTerm: { term: 3 }, promotion: { a: false } }, "a")).toBe("NOT PROMOTED");
});
