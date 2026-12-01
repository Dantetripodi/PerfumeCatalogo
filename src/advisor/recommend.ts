import { Perfume } from "../types";
import { AdvisorFeedbackScore, advisorContextKey, stableProductKey } from "./feedback";

export interface AdvisorIntent {
  gender?: Perfume["gender"];
  maxPrice?: number;
  context: string[];
  profile: string[];
  avoid: string[];
  home: boolean;
}

export interface AdvisorMatch {
  perfume: Perfume;
  reason: string;
  score: number;
}

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const has = (text: string, terms: string[]) => terms.some(term => text.includes(term));
const fullSizeFragranceCollections = new Set<Perfume["collection"]>(["regular", "arabe", "arabic", "jacques"]);

function isFullSizeFragrance(perfume: Perfume): boolean {
  if (!fullSizeFragranceCollections.has(perfume.collection)) return false;

  const presentation = normalize(`${perfume.name} ${perfume.size}`);
  if (/\b(probador|tester|mini(?:atura)?|travel\s?size|viaje)\b/.test(presentation)) return false;

  const volume = /(\d+(?:[.,]\d+)?)\s?ml\b/.exec(presentation);
  return !volume || Number(volume[1].replace(",", ".")) >= 30;
}

export function parseAdvisorMessage(message: string, previous?: AdvisorIntent): AdvisorIntent {
  const text = normalize(message);
  const intent: AdvisorIntent = previous
    ? { ...previous, context: [...previous.context], profile: [...previous.profile], avoid: [...previous.avoid] }
    : { context: [], profile: [], avoid: [], home: false };

  if (has(text, ["masculino", "hombre", "varon", "para el"] )) intent.gender = "masculino";
  if (has(text, ["femenino", "mujer", "dama"])) intent.gender = "femenino";
  if (has(text, ["unisex", "cualquiera"])) intent.gender = "unisex";
  if (has(text, ["verano", "calor", "calido", "calida", "primavera"])) intent.context.push("calor");
  if (has(text, ["invierno", "frio", "fria", "otono"])) intent.context.push("frio");
  if (has(text, ["noche", "nocturno", "nocturna"])) intent.context.push("noche");
  if (has(text, ["fiesta", "evento", "casamiento", "boda", "salir", "salida", "cita"])) intent.context.push("salida");
  if (has(text, ["oficina", "trabajo", "diario", "todos los dias", "dia a dia"])) intent.context.push("diario");
  if (has(text, ["hogar", "ambiente", "casa", "difusor", "home spray"])) intent.home = true;
  if (has(text, ["fresco", "fresca", "citrico", "acuatica", "acuatico", "marino"])) intent.profile.push("fresco");
  if (has(text, ["dulce", "vainilla", "caramelo", "gourmand"])) intent.profile.push("dulce");
  if (has(text, ["intenso", "intensa", "potente", "con presencia"])) intent.profile.push("intenso");
  if (has(text, ["floral", "flores", "rosa", "jazmin"])) intent.profile.push("floral");
  if (has(text, ["amaderado", "madera", "cedro", "sandalo" ])) intent.profile.push("amaderado");
  if (/no\s+(?:muy\s+)?dulce|menos dulce|evitar dulce/.test(text)) {
    intent.avoid.push("dulce");
    intent.profile = intent.profile.filter(profile => profile !== "dulce");
  }
  const budget = /(?:hasta|maximo|menos de|presupuesto(?: de)?|\$)\s*\$?\s*([\d.]+)\s*(mil|k|lucas)?/.exec(text);
  if (budget) {
    const amount = Number(budget[1].replace(/\./g, ""));
    intent.maxPrice = amount * (budget[2] ? 1000 : 1);
  }
  return intent;
}

export function needsAdvisorGender(intent: AdvisorIntent): boolean {
  return !intent.gender && !intent.home;
}

function perfumeEvidence(perfume: Perfume) {
  return normalize([
    perfume.category,
    perfume.description,
    ...perfume.notes.top,
    ...perfume.notes.middle,
    ...perfume.notes.base,
  ].join(" "));
}

export function recommendPerfumes(perfumes: Perfume[], intent: AdvisorIntent, feedback: AdvisorFeedbackScore[] = []): AdvisorMatch[] {
  const contextKey = advisorContextKey(intent);
  return perfumes
    .filter(perfume => !["out-of-stock", "not-listed"].includes(perfume.supplierAvailability ?? "unknown"))
    .filter(perfume => intent.home
      ? perfume.collection === "home"
      : isFullSizeFragrance(perfume))
    .filter(perfume => !intent.gender || perfume.gender === intent.gender || perfume.gender === "unisex")
    .filter(perfume => !intent.maxPrice || (typeof perfume.price === "number" && perfume.price <= intent.maxPrice))
    .map(perfume => {
      const evidence = perfumeEvidence(perfume);
      let score = 0;
      const reasons: string[] = [];
      for (const context of intent.context) {
        const terms = context === "calor" ? ["verano", "primavera", "calido", "fresco", "citrico", "acuat"]
          : context === "frio" ? ["invierno", "otono", "intenso", "dulce", "amader", "oriental"]
            : context === "noche" ? ["noche", "intenso", "seductor", "oriental", "amader", "especiado", "ambar"]
              : context === "salida" ? ["fiesta", "salida", "noche", "intenso", "presencia", "seductor"]
                : ["diario", "oficina", "versatil", "suave", "fresco", "limpio"];
        const matched = terms.find(term => evidence.includes(term));
        if (matched) {
          score += 2;
          if (matched === "verano" || matched === "noche" || matched === "oficina") reasons.push(`la descripción la asocia con ${context === "calor" ? "clima cálido" : context}`);
          else reasons.push(`su perfil incluye rasgos ${context === "calor" ? "frescos" : context === "frio" || context === "noche" ? "intensos" : "versátiles"}`);
        }
      }
      for (const profile of intent.profile) {
        const terms = profile === "fresco" ? ["citrico", "acuat", "fresco", "marino", "bergamota", "limon"]
          : profile === "dulce" ? ["dulce", "vainilla", "caramelo", "gourmand", "praline"]
            : profile === "intenso" ? ["intenso", "oriental", "ambar", "especiado", "oud"]
              : profile === "floral" ? ["floral", "rosa", "jazmin", "flor"]
                : ["amader", "cedro", "sandalo", "vetiver"];
        if (terms.some(term => evidence.includes(term))) {
          score += 2;
          reasons.push(`incluye notas o familia de perfil ${profile}`);
        }
      }
      for (const avoid of intent.avoid) if (evidence.includes(avoid)) score -= 4;
      if (typeof perfume.price === "number" && intent.maxPrice) score += Math.max(0, 1 - perfume.price / intent.maxPrice);
      const productKey = stableProductKey(perfume.collection, perfume.name, perfume.size);
      const learned = feedback.find(item => item.product_key === productKey && item.context_key === contextKey);
      if (learned) score += Math.max(-2, Math.min(3, learned.fit_count + learned.sold_count * 2 - learned.no_fit_count));
      if (perfume.supplierAvailability === "available") score += 0.5;
      return { perfume, score, reason: reasons[0] ?? "coincide con género y presupuesto; la ficha tiene pocos datos para justificar más" };
    })
    .filter(match => match.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
