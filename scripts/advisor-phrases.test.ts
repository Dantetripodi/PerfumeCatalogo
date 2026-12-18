import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAdvisorMessage, type AdvisorIntent } from "../src/advisor/recommend";

interface PhraseCase {
  id: string;
  category: string;
  phrase: string;
  expect: Record<string, unknown>;
}

const { cases } = JSON.parse(
  readFileSync(new URL("../src/advisor/fixtures/customer-phrases.json", import.meta.url), "utf8")
) as { cases: PhraseCase[] };

// Categories the rule parser is expected to pass. Add a category here once it is implemented.
const ENFORCED = new Set(["budget", "gift"]);

function mismatches(intent: AdvisorIntent, expected: Record<string, unknown>): string[] {
  const got = intent as unknown as Record<string, unknown>;
  const failures: string[] = [];
  for (const [key, want] of Object.entries(expected)) {
    const value = got[key];
    let ok: boolean;
    if (want === null) ok = value === undefined;
    else if (Array.isArray(want)) ok = Array.isArray(value) && want.every(item => (value as unknown[]).includes(item));
    else if (typeof want === "object") {
      ok = typeof value === "object" && value !== null &&
        Object.entries(want).every(([k, v]) => (value as Record<string, unknown>)[k] === v);
    } else if (want === false) ok = !value;
    else ok = value === want;
    if (!ok) failures.push(`${key}: expected ${JSON.stringify(want)}, got ${JSON.stringify(value)}`);
  }
  return failures;
}

for (const c of cases.filter(item => ENFORCED.has(item.category))) {
  test(`[${c.category}] ${c.id}: "${c.phrase}"`, () => {
    assert.deepEqual(mismatches(parseAdvisorMessage(c.phrase), c.expect), []);
  });
}
