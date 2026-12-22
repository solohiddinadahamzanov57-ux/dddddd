import test from "node:test";
import assert from "node:assert/strict";
import { commission, discount } from "./money.ts";
import { bishkekISO, bishkekDay, isOpen } from "./time.ts";
import { normalizePhone } from "./phone.ts";

test("commission is 20% with a 20 som floor per box", () => {
  assert.equal(commission(100, 1, false), 20);
  assert.equal(commission(150, 2, false), 60);
  assert.equal(commission(80, 1, false), 20);
  assert.equal(commission(80, 3, false), 60);
});
test("promo is 10% without the floor", () => {
  assert.equal(commission(100, 1, true), 10);
  assert.equal(commission(250, 2, true), 50);
});
test("discount", () => assert.equal(discount(150, 400), 63));
test("Bishkek time is UTC+6 regardless of the device zone", () => {
  assert.equal(new Date(bishkekISO("2026-12-22", "19:30")).toISOString(), "2026-12-22T13:30:00.000Z");
  assert.equal(bishkekDay(new Date("2026-12-22T18:30:00Z")), "2026-12-23");
});
test("window state", () => {
  const b = { start: "2026-12-22T13:00:00Z", end: "2026-12-22T14:00:00Z" };
  assert.equal(isOpen(b, new Date("2026-12-22T13:30:00Z")), true);
  assert.equal(isOpen(b, new Date("2026-12-22T14:00:00Z")), false);
});
test("phone normalisation", () => {
  assert.equal(normalizePhone("0555 123 456"), "+996555123456");
  assert.equal(normalizePhone("+996 (555) 12-34-56"), "+996555123456");
  assert.equal(normalizePhone("555123456"), "+996555123456");
  assert.equal(normalizePhone("+82 10 1234 5678"), "+821012345678");
  assert.equal(normalizePhone("+99655512345"), null);
  assert.equal(normalizePhone("12345"), null);
});
