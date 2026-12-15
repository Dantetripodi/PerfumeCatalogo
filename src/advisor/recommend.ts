import type { Perfume } from "../types";
import { buildProfile, findNote, fold, isEligible, rules } from "./profile";

type PriceRule = { kind: "exact" | "max" | "lt" | "range"; amount: number; upper?: number };
type Origin = "explicit" | "inferred";
export interface AdvisorIntent {
  gender?: Perfume["gender"];
  price?: PriceRule;
  season?: keyof typeof rules.climate | undefined;
  climate?: "hot" | "mild" | "cold";
  occasion?: keyof typeof rules.occasion;
  time?: "day" | "afternoon" | "night";
  intensity?: "suave" | "media" | "intensa";
  name?: string;
  immediate?: boolean;
  unsupported?: boolean;
  ambiguous?: boolean;
  strictContext?: boolean;
  context: string[];
  profile: string[];
  avoid: string[];
  excludedNotes: string[];
  origins: Record<string, Origin>;
}
export interface AdvisorMatch {
  perfume: Perfume;
  reason: string;
  score: number;
  coverage: number;
  reasons: string[];
}
export interface AdvisorResult {
  matches: AdvisorMatch[];
  discarded: Record<string, number>;
  reply: string;
}

const tasteTerms: Record<string, string[]> = {
  fresco: ["fresco", "fresca", "frescos", "frescas"],
  citrico: ["citrico", "citrica", "citricos"],
  acuatico: ["acuatico", "acuatica", "marino", "marina"],
  verde: ["verde", "verdes"],
  floral: ["floral", "florales"],
  frutal: ["frutal", "frutales"],
  dulce: ["dulce", "dulces", "gourmand"],
  amaderado: ["amaderado", "amaderada", "maderas"],
  especiado: ["especiado", "especiada", "especias"],
  aromatico: ["aromatico", "aromatica"],
  calido: ["calido", "calida"]
};
const has = (text: string, pattern: RegExp) => pattern.test(text);
const word = (text: string, term: string) => new RegExp('(?:^|[^a-z0-9])' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^a-z0-9])').test(text);
const nameKey = (name: string) => fold(name).replace(/\b\d+(?:[.,]\d+)?\s*ml\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const unique = (items: string[]) => [...new Set(items)];
const empty = (): AdvisorIntent => ({ context: [], profile: [], avoid: [], excludedNotes: [], origins: {} });

function parseAmount(raw: string, unit?: string) {
  const n = Number(raw.replace(/[.,]/g, ""));
  if (unit) return n * 1000;
  if (/[.,]\d{3}$/.test(raw)) return n;
  return n >= 10 && n <= 99 ? n * 1000 : n;
}

export function parseAdvisorMessage(message: string, previous?: AdvisorIntent, perfumes: Perfume[] = []): AdvisorIntent {
  let text = fold(message);
  // A standalone context starts a new search. Explicit follow-ups keep the
  // other preferences, such as "y para invierno" or "no, mejor otoño".
  const hasContext = /\b(verano|estival|primavera|otono|invierno|calor|frio|cita|cena|almuerzo|comida|restaurante|oficina|trabajo|laburo|facultad|estudio|fiesta|boliche|discoteca|casual|diario|noche|nocturno|nocturna|tarde|mediodia|manana)\b/.test(text);
  const followUp = /^(?:y\b|tambien\b|pero\b|ademas\b|no\b|mejor\b|en vez de\b|que sea\b|que sean\b)/.test(text);
  const prior = hasContext && !followUp ? undefined : previous;
  const intent: AdvisorIntent = prior
    ? { ...prior, context: [...prior.context], profile: [...prior.profile], avoid: [...prior.avoid],
      excludedNotes: [...prior.excludedNotes], origins: { ...prior.origins } }
    : empty();
  intent.ambiguous = false;
  intent.unsupported = false;
  const normalizedNameQuery = nameKey(text);
  const direct = perfumes.filter(p => isEligible(p) && nameKey(p.name).length >= 3 &&
    word(normalizedNameQuery, nameKey(p.name)))
    .sort((a, b) => nameKey(b.name).length - nameKey(a.name).length || a.id - b.id)[0];
  if (direct) {
    const fresh = empty();
    fresh.name = nameKey(direct.name);
    fresh.origins.name = "explicit";
    return fresh;
  }
  if (/\b(home|difusor(?:es)?|ambientador(?:es)?|sahumerios?|cremas?|jabon(?:es)?|probador(?:es)?|minis?|accesorios?)\b/.test(text)) {
    intent.unsupported = true;
    return intent;
  }
  if (/\b(?:empezar de nuevo|reiniciar|empezamos de nuevo|borrar preferencias)\b/.test(text)) return empty();
  delete intent.name;
  if (/\b(?:no,? mejor|mejor|en vez de)\b/.test(text)) {
    delete intent.strictContext;
    delete intent.immediate;
    if (/\b(verano|primavera|otono|invierno)\b/.test(text)) delete intent.climate;
  }
  // A stated correction replaces the matching field while retaining other preferences.
  if (/\b(?:sin presupuesto|quita(?:r)? (?:el )?precio|ignora(?:r)? (?:el )?precio)\b/.test(text)) delete intent.price;
  if (/\b(?:cualquiera|sin genero|sin preferencia de genero)\b/.test(text)) delete intent.gender;

  const amount = '(\\d+(?:[.,]\\d{3})?)(?:\\s*(mil|k|lucas?))?';
  const range = new RegExp('\\bentre\\s+\\$?\\s*' + amount + '\\s+(?:y|a)\\s+\\$?\\s*' + amount + '\\b').exec(text);
  const bound = new RegExp('\\b(hasta|maximo|maxima|tope(?: de)?|menos de|mas barato que|menor (?:a|que)|presupuesto(?: de)?)\\s*\\$?\\s*' + amount + '\\b').exec(text);
  const explicit = new RegExp('\\$\\s*' + amount + '\\b|\\b' + amount + '\\s*(?:pesos|ars)\\b').exec(text);
  const abbreviated = new RegExp('(?:^|\\s)(\\d{2}|\\d{5,})(?:\\s*(mil|k|lucas?))?(?=\\s|$)').exec(text);
  const contextCue = /\b(verano|invierno|otono|primavera|calor|frio|para|precio|pesos|presupuesto|de)\b/.test(text);
  const sizeOrAge = /\b\d+\s*(ml|anos|edad|cm)\b|\b(edad|tengo)\s+\d+\b/.test(text);
  if (range) {
    intent.price = { kind: "range", amount: parseAmount(range[1], range[2] || range[4]), upper: parseAmount(range[3], range[4]) };
    if (intent.price.amount > intent.price.upper!) [intent.price.amount, intent.price.upper] = [intent.price.upper!, intent.price.amount];
    text = text.replace(range[0], " ");
  } else if (bound) {
    intent.price = { kind: /menos de|mas barato que|menor/.test(bound[1]) ? "lt" : "max", amount: parseAmount(bound[2], bound[3]) };
    text = text.replace(bound[0], " ");
  } else if (explicit) {
    const raw = explicit[1] ?? explicit[3];
    const unit = explicit[2] ?? explicit[4];
    intent.price = { kind: "exact", amount: !unit ? Number(raw.replace(/[.,]/g, "")) : parseAmount(raw, unit) };
    text = text.replace(explicit[0], " ");
  } else if (abbreviated && !sizeOrAge && (contextCue || abbreviated[2] || /^\s*\d+\s*$/.test(text))) {
    intent.price = { kind: "exact", amount: parseAmount(abbreviated[1], abbreviated[2]) };
    text = text.replace(abbreviated[0], " ");
  } else if (sizeOrAge || (abbreviated && !contextCue)) intent.ambiguous = true;
  if (intent.price) intent.origins.price = "explicit";

  // Remove negative clauses before matching positive preferences.
  const negative = /\b(?:sin|evitar|evita|no quiero|no me gusta(?:n)?)\s+([^,.;]+?)(?=\s+(?:para|pero|con|en|y)\b|[,.;]|$)/g;
  text = text.replace(negative, (_whole, clause: string) => {
    const note = findNote(clause.trim());
    if (note) intent.excludedNotes = unique([...intent.excludedNotes, note.id]);
    else {
      const facet = Object.entries(tasteTerms).find(([, terms]) => terms.some(term => word(clause, term)))?.[0];
      if (facet) intent.avoid = unique([...intent.avoid, facet]);
      else if (clause.trim()) intent.excludedNotes = unique([...intent.excludedNotes, clause.trim()]);
    }
    return " ";
  });
  if (/\b(?:no empalagoso|no empalagosa|menos dulce|poco dulce)\b/.test(text)) {
    intent.avoid = unique([...intent.avoid, "dulce"]);
    intent.profile = intent.profile.filter(x => x !== "dulce");
    text = text.replace(/\b(?:no empalagoso|no empalagosa|menos dulce|poco dulce)\b/g, " ");
  }
  const set = <K extends keyof AdvisorIntent>(key: K, value: AdvisorIntent[K]) => {
    intent[key] = value;
    intent.origins[key] = "explicit";
  };
  if (/\b(masculinos?|hombres?|varon|varones|caballeros?)\b|\bpara el\s*$/.test(text)) set("gender", "masculino");
  else if (/\b(femeninos?|mujer|mujeres|damas?)\b|\bpara ella\b/.test(text)) set("gender", "femenino");
  else if (/\bunisex\b/.test(text)) set("gender", "unisex");
  const seasons: [RegExp, NonNullable<AdvisorIntent["season"]>][] = [
    [/\b(verano|estival)\b/, "summer"], [/\bprimavera\b/, "spring"],
    [/\botono\b/, "autumn"], [/\binvierno\b/, "winter"]
  ];
  for (const [pattern, value] of seasons) if (has(text, pattern)) {
    set("season", value);
    delete intent.climate;
    delete intent.origins.climate;
  }
  const climate = /\b(calor|caluroso|calurosa|hace caliente)\b/.test(text) ? "hot"
    : /\b(frio|fria|hace fresco)\b/.test(text) ? "cold"
      : /\b(templado|templada|clima suave)\b/.test(text) ? "mild" : undefined;
  if (climate) {
    if (!seasons.some(([pattern]) => pattern.test(text))) {
      delete intent.season;
      delete intent.origins.season;
    }
    set("climate", climate);
  }
  const occasions: [RegExp, NonNullable<AdvisorIntent["occasion"]>][] = [
    [/\b(cita|cena romantica)\b/, "date"], [/\b(almuerzo|comida|restaurante|cenar|cena)\b/, "meal"],
    [/\b(oficina|trabajo|laburo|facultad|estudio)\b/, "office"],
    [/\b(fiesta|boliche|discoteca)\b/, "party"], [/\b(casual|diario|dia a dia)\b/, "casual"]
  ];
  for (const [pattern, value] of occasions) if (pattern.test(text)) { set("occasion", value); break; }
  if (/\b(noche|nocturno|nocturna)\b/.test(text)) set("time", "night");
  else if (/\btarde\b/.test(text)) set("time", "afternoon");
  else if (/\b(dia|mediodia|manana)\b/.test(text)) set("time", "day");
  if (/\b(intenso|intensa|potente)\b/.test(text)) set("intensity", "intensa");
  else if (/\b(suave|discreto|discreta)\b/.test(text)) set("intensity", "suave");
  else if (/\b(intensidad media|moderado|moderada)\b/.test(text)) set("intensity", "media");
  if (/\b(entrega inmediata|disponible ya|para hoy|stock propio)\b/.test(text)) set("immediate", true);
  if (/\b(solo|exclusivamente|imprescindible)\b/.test(text)) set("strictContext", true);
  const tastes = Object.entries(tasteTerms).filter(([, terms]) => terms.some(term => word(text, term))).map(([key]) => key);
  if (tastes.length) {
    intent.profile = tastes;
    intent.origins.profile = "explicit";
    intent.avoid = intent.avoid.filter(item => !tastes.includes(item));
  }
  intent.context = [intent.season, intent.climate, intent.occasion, intent.time].filter((v): v is NonNullable<typeof v> => !!v);
  return intent;
}

function affinity(perfume: Perfume, weights: Record<string, number>) {
  let total = 0;
  let stages = 0;
  for (const stage of ["top", "middle", "base"] as const) {
    const notes = [...new Set((perfume.notes?.[stage] ?? []).map(fold).filter(Boolean))];
    if (!notes.length) continue;
    const weight = rules.stageWeights[stage];
    stages += weight;
    const stageScore = notes.reduce((sum, raw) => {
      const facets = findNote(raw)?.facets ?? [];
      const positive = Math.max(0, ...facets.map(f => weights[f] ?? 0));
      const negative = Math.max(0, ...facets.map(f => -(weights[f] ?? 0)));
      return sum + positive - negative;
    }, 0) / notes.length;
    // Sparse pyramids provide less evidence than several declared notes.
    total += weight * stageScore * (0.75 + 0.25 * Math.min(notes.length / 3, 1));
  }
  return stages ? Math.max(0, total / stages) : 0;
}

function declaredSeasons(perfume: Perfume): string[] {
  // The normalized season field is inferred from category, so use only an
  // explicit season statement in the catalog description.
  const description = fold(perfume.description ?? "");
  const label = description.match(/temporada ideal:\s*([^.|]+)/)?.[1]
    ?? description.match(/se recomienda para\s+([^.|]+)/)?.[1] ?? "";
  if (/todo el ano|todas las estaciones/.test(label)) return [];
  return ["summer", "spring", "autumn", "winter"].filter((_, index) =>
    [/\bverano\b/, /\bprimavera\b/, /\botono\b/, /\binvierno\b/][index].test(label));
}

export function evaluateAdvisor(perfumes: Perfume[], intent: AdvisorIntent): AdvisorResult {
  const discarded: Record<string, number> = {};
  const discard = (why: string) => { discarded[why] = (discarded[why] ?? 0) + 1; };
  const result: AdvisorMatch[] = [];
  if (intent.unsupported) return { matches: [], discarded, reply: "Por ahora asesoro sobre perfumes personales grandes y Jacques Ryon. Para otras líneas, usá la búsqueda del catálogo." };
  if (intent.ambiguous) return { matches: [], discarded, reply: "¿Ese número es un precio en pesos o el tamaño del frasco?" };
  if (intent.immediate) return { matches: [], discarded, reply: "No puedo verificar stock propio ni entrega inmediata. La disponibilidad del proveedor indica posibilidad de pedido." };
  if (!intent.name && !intent.price && !intent.gender && !intent.context.length && !intent.profile.length &&
      !intent.avoid.length && !intent.excludedNotes.length && !intent.intensity) {
    return { matches: [], discarded, reply: "¿Qué aromas, ocasión o presupuesto tenés en mente?" };
  }
  if (intent.intensity && !intent.name && !intent.profile.length && !intent.context.length && !intent.price && !intent.gender) {
    return { matches: [], discarded, reply: "La intensidad no está verificada en las fichas. ¿Qué aromas u ocasión preferís?" };
  }
  for (const perfume of perfumes) {
    if (!isEligible(perfume)) { discard("linea o tamaño"); continue; }
    if (["out-of-stock", "not-listed"].includes(perfume.supplierAvailability ?? "unknown")) { discard("proveedor sin disponibilidad"); continue; }
    if (intent.name && nameKey(perfume.name) !== intent.name) { discard("nombre"); continue; }
    if (intent.gender && perfume.gender !== intent.gender && perfume.gender !== "unisex") { discard("género"); continue; }
    const targetSeason = intent.climate === "hot" ? "summer" : intent.climate === "cold" ? "winter"
      : intent.climate ? undefined : intent.season;
    const seasons = declaredSeasons(perfume);
    if (targetSeason && seasons.length && !seasons.includes(targetSeason)) {
      discard("temporada declarada diferente"); continue;
    }
    if (intent.price) {
      const p = perfume.price;
      const { kind, amount, upper } = intent.price;
      if (typeof p !== "number" || !Number.isFinite(p) || (kind === "exact" && p !== amount) ||
        (kind === "max" && p > amount) || (kind === "lt" && p >= amount) ||
        (kind === "range" && (p < amount || p > (upper ?? amount)))) { discard("precio"); continue; }
    }
    const profile = buildProfile(perfume);
    const rawNotes = Object.values(perfume.notes ?? {}).flat().map(fold);
    const excluded = intent.excludedNotes.some(n => {
      const canonical = findNote(n)?.id ?? fold(n);
      return rawNotes.some(raw => (findNote(raw)?.id ?? raw) === canonical);
    });
    if (excluded) { discard("nota excluida"); continue; }
    if (intent.excludedNotes.length && !profile.totalCount) { discard("notas no verificables"); continue; }

    const reasons: string[] = [];
    let score = 0;
    let active = 0;
    const add = (weight: number, value: number, label: string, facets: string[]) => {
      active += weight;
      score += weight * value;
      const found = facets.flatMap(f => profile.evidence[f] ?? []).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
      if (value > 0 && found.length) reasons.push(`${label}: declara ${found.join(", ")}`);
    };
    if (intent.profile.length || intent.avoid.length) {
      const values = intent.profile.map(f => Math.min(1, (profile.facets[f] ?? 0) * 4));
      const penalty = Math.max(0, ...intent.avoid.map(f => Math.min(1, (profile.facets[f] ?? 0) * 4)));
      const value = Math.max(0, (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 1) - penalty);
      add(rules.weights.taste, value, "Gustos", intent.profile);
      if (!intent.profile.length && intent.avoid.length && !profile.knownCount) {
        discard("preferencia sin evidencia"); continue;
      }
    }
    const occasionWeights = intent.occasion ? rules.occasion[intent.occasion] : undefined;
    const timeWeights = intent.time ? rules.time[intent.time] : undefined;
    const climateKey = intent.climate ?? intent.season;
    const climateWeights = climateKey ? rules.climate[climateKey] : undefined;
    const minimumEvidence = 0.08;
    const positiveFacets = (weights: Record<string, number>) =>
      Object.keys(weights).filter(f => weights[f] > 0 && (profile.facets[f] ?? 0) > 0);
    if (occasionWeights || timeWeights) {
      const occasionValue = occasionWeights ? affinity(perfume, occasionWeights) : undefined;
      const timeValue = timeWeights ? affinity(perfume, timeWeights) : undefined;
      if (occasionValue !== undefined && occasionValue < minimumEvidence) { discard("ocasión sin evidencia suficiente"); continue; }
      if (timeValue !== undefined && timeValue < minimumEvidence) { discard("momento sin evidencia suficiente"); continue; }
      const value = occasionValue !== undefined && timeValue !== undefined
        ? 0.8 * occasionValue + 0.2 * timeValue
        : occasionValue ?? timeValue ?? 0;
      active += rules.weights.occasion;
      score += rules.weights.occasion * value;
      if (occasionWeights) add(0, occasionValue!, "Ocasión", positiveFacets(occasionWeights));
      if (timeWeights) add(0, timeValue!, "Momento", positiveFacets(timeWeights));
    }
    if (climateWeights) {
      const declaredMatch = !!targetSeason && seasons.includes(targetSeason);
      const value = Math.min(1, affinity(perfume, climateWeights) + (declaredMatch ? 0.4 : 0));
      if (value < minimumEvidence) { discard("clima sin evidencia suficiente"); continue; }
      add(rules.weights.climate, value, "Clima", positiveFacets(climateWeights));
      if (declaredMatch) reasons.push("La ficha indica la temporada solicitada.");
    }
    if (intent.intensity) active += rules.weights.intensity; // No verified intensity in the catalog contract.
    const requiresAroma = !!(intent.profile.length || intent.occasion || intent.time || climateKey);
    if (requiresAroma && !intent.name && !reasons.length) { discard("evidencia olfativa insuficiente"); continue; }
    const genderBonus = intent.gender && perfume.gender === intent.gender ? 2 : 0;
    result.push({ perfume, score: (active ? score / active * 100 : 0) + genderBonus, coverage: profile.coverage,
      reasons, reason: reasons[0] ?? (intent.name ? "Coincide con el nombre del catálogo."
        : intent.excludedNotes.length ? `No figura ${intent.excludedNotes.join(", ")} entre las notas declaradas.`
          : intent.avoid.length ? "Se ordena según la presencia de las facetas que preferís evitar."
          : "Producto elegible del catálogo.") });
  }
  result.sort((a, b) => b.score - a.score || b.coverage - a.coverage || a.perfume.id - b.perfume.id);
  // Prefer distinct names among similarly ranked candidates.
  const ranked: AdvisorMatch[] = [];
  const remaining = [...result];
  const names = new Set<string>();
  while (remaining.length) {
    const best = remaining[0];
    const alternative = remaining.findIndex(m => !names.has(nameKey(m.perfume.name)) && m.score >= best.score - 5);
    const index = names.has(nameKey(best.perfume.name)) && alternative >= 0 ? alternative : 0;
    const [match] = remaining.splice(index, 1);
    ranked.push(match);
    names.add(nameKey(match.perfume.name));
  }
  const reply = ranked.length
    ? "Estas opciones pueden encajar con lo que buscás. Las notas son las declaradas en el catálogo."
    : intent.price?.kind === "exact"
      ? `No encontré opciones verificables a $${intent.price.amount.toLocaleString("es-AR")} con esos criterios. Podés cambiar el precio o pedir un rango.`
      : "No encontré coincidencias verificables con esos criterios. Probá cambiar el presupuesto o alguna preferencia.";
  return { matches: ranked, discarded, reply: ranked.length
    ? reply + (intent.excludedNotes.length ? " La exclusión se basa en las notas declaradas; no garantiza ausencia de ingredientes." : "") +
      (intent.intensity ? " La intensidad no está verificada en las fichas." : "")
    : reply };
}

export function recommendPerfumes(perfumes: Perfume[], intent: AdvisorIntent): AdvisorMatch[] {
  return evaluateAdvisor(perfumes, intent).matches;
}
