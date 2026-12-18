import test from "node:test";
import assert from "node:assert/strict";
import { buildQueryLogRow, redactPersonalData, MAX_MESSAGE_LENGTH } from "../src/advisor/queryLogPayload";
import { parseAdvisorMessage } from "../src/advisor/recommend";

test("redacts emails and phone numbers but keeps budgets", () => {
  assert.equal(redactPersonalData("escribime a juan.perez@gmail.com"), "escribime a [email]");
  assert.equal(redactPersonalData("mi cel 11 4563-0304 porfa"), "mi cel [telefono] porfa");
  assert.equal(redactPersonalData("+54 9 11 4563 0304"), "[telefono]");
  for (const phone of ["1145630304", "011 4563 0304", "15 4563 0304", "11.4563.0304", "11 4563.0304", "(011) 4563-0304"]) {
    assert.equal(redactPersonalData(`llamame ${phone}`), "llamame [telefono]", phone);
  }
  for (const budget of ["$40.000 verano", "tengo 50000", "entre 20 y 45 mil", "hasta 55 lucas",
    "entre 30000 50000", "30000-50000", "presupuesto 100 000 000"]) {
    assert.equal(redactPersonalData(budget), budget);
  }
});

test("very long pasted text is bounded before any regex runs", () => {
  const started = performance.now();
  const huge = "a".repeat(200_000);
  assert.ok(redactPersonalData(huge).length <= MAX_MESSAGE_LENGTH * 4);
  assert.ok(performance.now() - started < 200, "redaction must stay fast on huge input");
});

test("builds a bounded row with the parsed intent and result count", () => {
  const intent = parseAdvisorMessage("regalo para mi novia hasta 45 mil");
  const row = buildQueryLogRow({ message: "regalo para mi novia hasta 45 mil", intent, resultCount: 12, sessionId: "abc" });
  assert.equal(row.message, "regalo para mi novia hasta 45 mil");
  assert.equal(row.result_count, 12);
  assert.equal(row.session_id, "abc");
  assert.equal((row.intent as { gender?: string }).gender, "femenino");
  // origins is internal bookkeeping, not useful for analysis.
  assert.equal("origins" in row.intent, false);
  const long = buildQueryLogRow({ message: "x".repeat(1000), intent, resultCount: 0, sessionId: "abc" });
  assert.equal(long.message.length, MAX_MESSAGE_LENGTH);
});

test("blank messages produce no row", () => {
  const intent = parseAdvisorMessage("");
  assert.equal(buildQueryLogRow({ message: "   ", intent, resultCount: 0, sessionId: "abc" }), null);
});
