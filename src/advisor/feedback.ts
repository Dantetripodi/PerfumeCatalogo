import { supabase, SUPABASE_CONFIGURED } from "../lib/supabase";

export interface AdvisorFeedbackScore {
  product_key: string;
  context_key: string;
  fit_count: number;
  no_fit_count: number;
  sold_count: number;
}

export function stableProductKey(collection: string, name: string, size: string, supplierProductId?: number): string {
  if (supplierProductId) return `redyves:${supplierProductId}`;
  const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  return `${fold(collection)}:${fold(name)}:${fold(size)}`;
}

export function advisorContextKey(intent: { gender?: string; context: string[]; profile: string[] }): string {
  return [intent.gender ?? "cualquiera", ...intent.context, ...intent.profile].sort().join("|") || "general";
}

export async function getAdvisorFeedbackScores(): Promise<AdvisorFeedbackScore[]> {
  if (!SUPABASE_CONFIGURED) return [];
  const { data, error } = await supabase.rpc("get_advisor_feedback_scores");
  if (error || !data) return [];
  return data as AdvisorFeedbackScore[];
}

export async function saveAdvisorFeedback(input: {
  productKey: string;
  contextKey: string;
  signal: "fit" | "no_fit" | "sold";
}): Promise<boolean> {
  if (!SUPABASE_CONFIGURED) return false;
  const { error } = await supabase.from("perfume_advisor_feedback").insert({
    product_key: input.productKey,
    context_key: input.contextKey,
    signal: input.signal,
  });
  return !error;
}
