import { supabase, SUPABASE_CONFIGURED } from "../lib/supabase";
import type { AdvisorIntent } from "./recommend";
import { buildQueryLogRow } from "./queryLogPayload";

const SESSION_KEY = "dt-advisor-session";

/** Random per-tab id so a conversation's messages can be read together. Not tied to a person. */
function sessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const created = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return "no-session";
  }
}

/**
 * Records what customers ask the advisor so the phrase set reflects real
 * requests. Fire-and-forget: a logging failure must never affect the chat.
 */
export function logAdvisorQuery(message: string, intent: AdvisorIntent, resultCount: number): void {
  if (!SUPABASE_CONFIGURED) return;
  const row = buildQueryLogRow({ message, intent, resultCount, sessionId: sessionId() });
  if (!row) return;
  void supabase.from("advisor_queries").insert(row).then(({ error }) => {
    if (error) console.warn("Advisor query not logged:", error.message);
  });
}
