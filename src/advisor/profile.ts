import knowledge from "./knowledge.json";
import type { Perfume, Notes } from "../types";

export const KNOWLEDGE_VERSION = knowledge.version;
export const rules = knowledge.rules;
export const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
const lookup = new Map<string, typeof knowledge.notes[number]>();
for (const note of knowledge.notes) {
  for (const alias of [note.id, ...note.aliases]) lookup.set(fold(alias), note);
}

export function findNote(value: string) {
  return lookup.get(fold(value));
}

export function isEligible(perfume: Perfume): boolean {
  if (/\b(?:probador|tester)\b/.test(fold(perfume.name + " " + perfume.size))) return false;
  if (perfume.collection === "jacques") return true;
  if (!["regular", "arabe", "arabic"].includes(perfume.collection)) return false;
  const size = /^\s*(\d+(?:[.,]\d+)?)\s*ml\s*$/i.exec(perfume.size);
  return !!size && Number(size[1].replace(",", ".")) >= 100;
}

export function buildProfile(perfume: Pick<Perfume, "notes">) {
  const facets: Record<string, number> = {};
  const evidence: Record<string, string[]> = {};
  const unknown: string[] = [];
  let knownCount = 0;
  let totalCount = 0;
  let stageTotal = 0;
  for (const stage of ["top", "middle", "base"] as (keyof Notes)[]) {
    const notes = [...new Map((perfume.notes?.[stage] ?? []).filter(n => fold(n)).map(n => [fold(n), n.trim()])).values()];
    if (!notes.length) continue;
    const weight = rules.stageWeights[stage];
    stageTotal += weight;
    totalCount += notes.length;
    const stageIds = new Set<string>();
    for (const raw of notes) {
      const note = findNote(raw);
      if (!note) { unknown.push(fold(raw)); continue; }
      knownCount++;
      if (stageIds.has(note.id)) continue;
      stageIds.add(note.id);
      for (const facet of note.facets) {
        facets[facet] = (facets[facet] ?? 0) + weight / notes.length;
        (evidence[facet] ??= []).push(raw);
      }
    }
  }
  if (stageTotal) for (const facet of Object.keys(facets)) facets[facet] /= stageTotal;
  return { facets, evidence, unknown, coverage: totalCount ? knownCount / totalCount : 0,
    knownCount, totalCount, intensity: null, projection: null, longevity: null, version: KNOWLEDGE_VERSION };
}

export function validateKnowledge(): string[] {
  const errors: string[] = [];
  const seen = new Map<string, string>();
  for (const note of knowledge.notes) {
    if (!(note.source in knowledge.sources)) errors.push('Fuente desconocida: ' + note.id);
    for (const alias of [note.id, ...note.aliases]) {
      const key = fold(alias);
      if (seen.has(key)) errors.push('Alias repetido: ' + key);
      seen.set(key, note.id);
    }
    if (!note.facets.length) errors.push('Nota sin facetas: ' + note.id);
  }
  const sum = Object.values(rules.stageWeights).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 0.00001) errors.push('Pesos de etapas inválidos');
  if (Object.values(rules.weights).reduce((a, b) => a + b, 0) !== 100) errors.push('Pesos de afinidad inválidos');
  for (const group of [rules.climate, rules.occasion]) for (const values of Object.values(group)) {
    for (const weight of Object.values(values)) if (Math.abs(Number(weight)) > 1) errors.push('Afinidad fuera de rango');
  }
  return errors;
}
