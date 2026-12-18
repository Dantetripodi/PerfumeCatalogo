import type { AdvisorIntent } from "./recommend";

/** Matches the check constraint on public.advisor_queries.message. */
export const MAX_MESSAGE_LENGTH = 300;

// Bounded local part and domain keep this linear on long pasted text.
const EMAIL = /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+/g;
// A run of digits joined by spaces, dots, dashes or parentheses. Whether it is
// a phone is decided in isPhone, so budgets like "30000-50000" survive.
const DIGIT_RUN = /\+?\(?\d(?:[\s.\-()]{0,3}\d){7,}\)?/g;

/** Argentine phones have 10+ digits; budget groups end in "000" ("30000 50000"). */
function isPhone(run: string): boolean {
  const digits = run.replace(/\D/g, "");
  if (digits.length < 10) return false;
  return !run.split(/\D+/).some(group => group.length >= 4 && group.endsWith("000"));
}

/** Customers sometimes paste contact details; they must never reach the log. */
export function redactPersonalData(message: string): string {
  // Cut first: the log keeps 300 characters, and regexes must never see a huge paste.
  return message.slice(0, MAX_MESSAGE_LENGTH * 4)
    .replace(EMAIL, "[email]")
    .replace(DIGIT_RUN, run => isPhone(run) ? "[telefono]" : run);
}

export interface QueryLogRow {
  message: string;
  intent: Omit<AdvisorIntent, "origins">;
  result_count: number;
  session_id: string;
}

export function buildQueryLogRow(input: {
  message: string;
  intent: AdvisorIntent;
  resultCount: number;
  sessionId: string;
}): QueryLogRow | null {
  const message = redactPersonalData(input.message.trim()).slice(0, MAX_MESSAGE_LENGTH);
  if (!message) return null;
  // origins is internal parser bookkeeping, not useful for analysis.
  const intent: Partial<AdvisorIntent> = { ...input.intent };
  delete intent.origins;
  return { message, intent: intent as QueryLogRow["intent"], result_count: input.resultCount, session_id: input.sessionId };
}
