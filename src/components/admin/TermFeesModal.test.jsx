import React, { act } from "react";
import { createRoot } from "react-dom/client";
import TermFeesModal from "./TermFeesModal";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let container;

const db = (extra = {}) => ({
  currentTerm: { term: 3 }, promotion: {},
  students: [{ id: "1", class: "JSS 3" }, { id: "2", class: "SSS 3" }],
  nextTermFees: {}, ...extra,
});
async function mount(props) {
  container = document.createElement("div");
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<TermFeesModal onClose={() => {}} {...props} />); });
}
const inputs = () => [...container.querySelectorAll("input")];
async function type(i, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  await act(async () => { setter.call(inputs()[i], value); inputs()[i].dispatchEvent(new Event("input", { bubbles: true })); });
}
const save = () => act(async () => {
<<<<<<< HEAD
  [...container.querySelectorAll("button")].find((b) => b.textContent === "Save settings").dispatchEvent(new MouseEvent("click", { bubbles: true }));
=======
  [...container.querySelectorAll("button")].find((b) => b.textContent === "Save fees").dispatchEvent(new MouseEvent("click", { bubbles: true }));
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
});
afterEach(() => { document.body.innerHTML = ""; });

test("lists current classes plus the class promoted students move into", async () => {
  await mount({ db: db(), onSave: jest.fn() });
  const labels = [...container.querySelectorAll("label")].map((l) => l.textContent);
<<<<<<< HEAD
  expect(labels).toEqual(["JSS 3 (\u20A6)", "SSS 1 (\u20A6)", "SSS 3 (\u20A6)", "School phone number for parents"]);
=======
  expect(labels).toEqual(["JSS 3 (\u20A6)", "SSS 1 (\u20A6)", "SSS 3 (\u20A6)"]);
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
});

test("saves entered amounts as numbers and keeps fees for classes not listed", async () => {
  const onSave = jest.fn();
  await mount({ db: db({ nextTermFees: { "Old Class": 1000 } }), onSave });
  await type(0, "55,000");
  await type(1, "60000");
  await save();
<<<<<<< HEAD
  expect(onSave).toHaveBeenCalledWith({ fees: { "Old Class": 1000, "JSS 3": 55000, "SSS 1": 60000 }, phone: "" });
=======
  expect(onSave).toHaveBeenCalledWith({ "Old Class": 1000, "JSS 3": 55000, "SSS 1": 60000 });
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
});

test("clearing a box removes that class's fee", async () => {
  const onSave = jest.fn();
  await mount({ db: db({ nextTermFees: { "JSS 3": 55000, "SSS 1": 60000 } }), onSave });
  expect(inputs()[0].value).toBe("55000");
  await type(0, "");
  await save();
<<<<<<< HEAD
  expect(onSave).toHaveBeenCalledWith({ fees: { "SSS 1": 60000 }, phone: "" });
=======
  expect(onSave).toHaveBeenCalledWith({ "SSS 1": 60000 });
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
});

test("a bad amount is rejected and nothing is saved", async () => {
  const onSave = jest.fn();
  await mount({ db: db(), onSave });
  await type(1, "lots");
  await save();
  expect(onSave).not.toHaveBeenCalled();
  expect(container.textContent).toContain("Enter a number");
});
<<<<<<< HEAD

describe("school phone number", () => {
  test("is pre-filled, cleaned up and saved with the fees", async () => {
    const onSave = jest.fn();
    await mount({ db: db({ schoolPhone: "08012345678" }), onSave });
    expect(inputs()[3].value).toBe("08012345678");
    await type(3, "0803 111 2222");
    await save();
    expect(onSave).toHaveBeenCalledWith({ fees: {}, phone: "08031112222" });
  });

  test("a bad number is rejected and nothing is saved", async () => {
    const onSave = jest.fn();
    await mount({ db: db(), onSave });
    await type(3, "call me");
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Enter digits only");
  });

  test("blank removes the number", async () => {
    const onSave = jest.fn();
    await mount({ db: db({ schoolPhone: "08012345678" }), onSave });
    await type(3, "");
    await save();
    expect(onSave).toHaveBeenCalledWith({ fees: {}, phone: "" });
  });
});
=======
>>>>>>> 80e773ddb0a7031c98082ab52777f9b18f0c54bb
