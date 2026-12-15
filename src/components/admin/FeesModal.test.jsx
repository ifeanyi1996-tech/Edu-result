import React, { act } from "react";
import { createRoot } from "react-dom/client";
import FeesModal from "./FeesModal";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const student = { id: "s1", name: "Ada Owing", class: "JSS 1" };
let container;

async function mount(props) {
  container = document.createElement("div");
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<FeesModal student={student} onClose={() => {}} {...props} />); });
}
async function type(value) {
  const input = container.querySelector("input");
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  await act(async () => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
}
const button = (label) => [...container.querySelectorAll("button")].find((b) => b.textContent.includes(label));
const click = (label) => act(async () => { button(label).dispatchEvent(new MouseEvent("click", { bubbles: true })); });

afterEach(() => { document.body.innerHTML = ""; });

test("marking as owing passes the amount as a number", async () => {
  const onSave = jest.fn();
  await mount({ onSave, onClear: jest.fn() });
  await type("15,000");
  await click("Mark as owing");
  expect(onSave).toHaveBeenCalledWith(15000);
});

test("blank amount marks as owing with no amount", async () => {
  const onSave = jest.fn();
  await mount({ onSave, onClear: jest.fn() });
  await click("Mark as owing");
  expect(onSave).toHaveBeenCalledWith(null);
});

test("a bad amount is rejected with a message and nothing is saved", async () => {
  const onSave = jest.fn();
  await mount({ onSave, onClear: jest.fn() });
  await type("lots");
  await click("Mark as owing");
  expect(onSave).not.toHaveBeenCalled();
  expect(container.textContent).toContain("Enter the amount as a number");
});

test("there is no Clear button until the student is owing", async () => {
  await mount({ onSave: jest.fn(), onClear: jest.fn() });
  expect(button("clear")).toBeUndefined();
});

test("an owing student shows the current amount and can be cleared or updated", async () => {
  const onSave = jest.fn(); const onClear = jest.fn();
  await mount({ entry: { amount: 15000 }, onSave, onClear });
  expect(container.querySelector("input").value).toBe("15000");
  expect(container.textContent).toContain("\u20A615,000");
  await click("clear");
  expect(onClear).toHaveBeenCalledTimes(1);
  await type("9000");
  await click("Update");
  expect(onSave).toHaveBeenCalledWith(9000);
});
