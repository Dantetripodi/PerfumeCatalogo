import { perfumes } from "../src/data/index";
import { buildProfile, findNote, fold, isEligible, KNOWLEDGE_VERSION, validateKnowledge } from "../src/advisor/profile";

const eligible = perfumes.filter(isEligible);
const unknown = new Map<string, number>();
const availability: Record<string, number> = {};
const collections: Record<string, number> = {};
const anomalies: { id: number; name: string; reason: string }[] = [];
let known = 0;
let total = 0;
let withThreeStages = 0;
let withoutNotes = 0;
let variants = 0;
for (const perfume of eligible) {
  collections[perfume.collection] = (collections[perfume.collection] ?? 0) + 1;
  const status = perfume.supplierAvailability ?? "unknown";
  availability[status] = (availability[status] ?? 0) + 1;
  if (perfume.variants?.length) variants++;
  const profile = buildProfile(perfume);
  known += profile.knownCount;
  total += profile.totalCount;
  if (Object.values(perfume.notes).every(stage => stage.length)) withThreeStages++;
  if (!profile.totalCount) withoutNotes++;
  for (const note of profile.unknown) unknown.set(note, (unknown.get(note) ?? 0) + 1);
}
for (const perfume of perfumes) {
  if (["regular", "arabe", "arabic"].includes(perfume.collection) &&
      !/^\s*\d+(?:[.,]\d+)?\s*ml\s*$/i.test(perfume.size)) {
    anomalies.push({ id: perfume.id, name: perfume.name, reason: "tamaño ambiguo: " + perfume.size });
  }
}
const prices = Object.fromEntries([40000, 55000].map(price => [price, eligible.filter(p => p.price === price).length]));
const errors = validateKnowledge();
const report = {
  source: "src/data local, sin conexión remota ni escrituras",
  knowledgeVersion: KNOWLEDGE_VERSION,
  catalog: perfumes.length, eligible: eligible.length, collections, availability,
  withThreeStages, withoutNotes, productsWithVariants: variants, exactPrices: prices,
  noteOccurrences: { known, total, coverage: total ? Number((known / total * 100).toFixed(2)) + "%" : "0%" },
  unknownDistinct: unknown.size,
  unknownNotes: [...unknown].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([note, count]) => ({ note, count, recognized: !!findNote(fold(note)) })),
  ambiguousSizes: anomalies, knowledgeErrors: errors
};
console.log(JSON.stringify(report, null, 2));
if (errors.length) process.exitCode = 1;
