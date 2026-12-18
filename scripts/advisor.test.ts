import test from "node:test";
import assert from "node:assert/strict";
import type { Perfume } from "../src/types";
import { perfumes } from "../src/data/index";
import { buildProfile, isEligible, validateKnowledge } from "../src/advisor/profile";
import { evaluateAdvisor, parseAdvisorMessage, recommendPerfumes } from "../src/advisor/recommend";

function product(overrides: Partial<Perfume> = {}): Perfume {
  return { id: 1, name: "Prueba", brand: "Yves", price: 55000, gender: "unisex", category: "floral",
    size: "100ml", image: "/test.webp", description: "", notes: { top: ["Bergamota"], middle: ["Jazmín"], base: ["Vainilla"] },
    collection: "regular", stock: "by-order", tags: [], slug: "prueba", supplierAvailability: "available", ...overrides };
}
const parse = (q: string) => parseAdvisorMessage(q);
const matches = (q: string, list: Perfume[]) => recommendPerfumes(list, parse(q));

test("knowledge valid and profiles rely on declared notes only", () => {
  assert.deepEqual(validateKnowledge(), []);
  const p = product({ notes: { top: ["Bergamota"], middle: [], base: [] }, intensity: "intensa", season: "invierno", longevity: "larga" });
  const profile = buildProfile(p);
  assert.equal(profile.facets.fresco, 1);
  assert.equal(profile.intensity, null);
  assert.equal(profile.projection, null);
  assert.equal(profile.longevity, null);
  assert.deepEqual(profile.evidence.fresco, ["Bergamota"]);
  assert.equal(buildProfile(product({ notes: { top: ["Desconocida"], middle: [], base: [] } })).coverage, 0);
  assert.equal(buildProfile(product({ notes: { top: ["Bergamota", "Desconocida"], middle: [], base: [] } })).coverage, 0.5);
});

test("price grammar: bare amounts are budgets; exact only when stated", () => {
  for (const q of ["40 verano", "de 40 para verano", "40 mil verano", "$40.000 verano"]) {
    assert.deepEqual(parse(q).price, { kind: "max", amount: 40000 }, q);
  }
  assert.deepEqual(parse("justo 40 mil verano").price, { kind: "exact", amount: 40000 });
  assert.deepEqual(parse("55k para el calor").price, { kind: "max", amount: 55000 });
  assert.deepEqual(parse("máximo 55 lucas").price, { kind: "max", amount: 55000 });
  assert.deepEqual(parse("más barato que 55").price, { kind: "lt", amount: 55000 });
  assert.deepEqual(parse("entre 45 y 55").price, { kind: "range", amount: 45000, upper: 55000 });
  assert.deepEqual(parse("40 pesos").price, { kind: "max", amount: 40 });
  assert.equal(parse("100 ml").ambiguous, true);
  assert.equal(parse("tengo 16").ambiguous, true);
  assert.equal(parse("para mi hermana de 16").price, undefined);
  const list = [40000, 45000, 55000, 60000, "Consultar" as const].map((price, i) => product({ id: i + 1, price }));
  assert.deepEqual(matches("hasta 55", list).map(m => m.perfume.price).sort(), [40000, 45000, 55000]);
  assert.deepEqual(matches("más barato que 55", list).map(m => m.perfume.price).sort(), [40000, 45000]);
  assert.deepEqual(matches("entre 45 y 55", list).map(m => m.perfume.price).sort(), [45000, 55000]);
  assert.equal(matches("55 verano", list).every(m => typeof m.perfume.price === "number" && m.perfume.price <= 55000), true);
  assert.deepEqual(matches("justo 55", list).map(m => m.perfume.price), [55000]);
});

test("with a budget, good fits near it lead, but a poor fit never wins on price alone", () => {
  // In the local catalog "$55.000 verano" used to lead with an $18.000 Jacques 50ml.
  const top = matches("$55.000 verano", perfumes)[0].perfume.price;
  assert.ok(typeof top === "number" && top >= 45000, `top result costs ${top}`);
  const fresh = product({ id: 1, price: 45000, notes: { top: ["Bergamota", "Limón"], middle: ["Lavanda"], base: ["Vetiver"] } });
  // Only one fresh note out of eight: a weak fit, even though it sits right at the budget.
  const sweet = product({ id: 2, price: 55000,
    notes: { top: ["Bergamota", "Canela", "Pimienta"], middle: ["Rosa", "Jazmín"], base: ["Vainilla", "Caramelo", "Ámbar"] } });
  assert.equal(matches("fresco hasta 55 mil", [sweet, fresh])[0].perfume.id, 1);
});

test("a budget favors options close to it; 'barato' favors the cheapest", () => {
  const list = [18000, 45000, 55000].map((price, i) => product({ id: i + 1, price }));
  assert.equal(matches("hasta 55 mil", list)[0].perfume.price, 55000);
  assert.equal(matches("algo barato", list)[0].perfume.price, 18000);
});

test("a gift without a recipient asks before guessing", () => {
  const result = evaluateAdvisor([product()], parse("un regalo, no sé qué le gusta"));
  assert.equal(result.matches.length, 0);
  assert.match(result.reply, /hombre, para mujer/);
  const answered = parseAdvisorMessage("para mujer", parse("un regalo"));
  assert.equal(answered.clarify, undefined);
  assert.equal(answered.gender, "femenino");
  assert.equal(parse("para el verano").gender, undefined);
  // Words that look like recipients but are not.
  assert.equal(parse("madre perla y vainilla").gender, undefined);
  assert.equal(parse("un amigo me lo recomendó, quiero algo dulce").gender, undefined);
  assert.equal(parse("perfume para el que sale de noche").gender, undefined);
  assert.equal(parse("para mi amiga, algo floral").gender, "femenino");
  // Two recipients of different genders: ask instead of picking one.
  const both = parse("regalo para mi mamá y mi papá");
  assert.equal(both.gender, undefined);
  assert.equal(both.clarify, "gender");
  assert.deepEqual(parse("tengo 50000").price, { kind: "max", amount: 50000 });
  // The question offers "te da igual", so that answer must show results of any gender.
  const list = [product({ id: 1, gender: "femenino" }), product({ id: 2, gender: "masculino" })];
  for (const answer of ["te da igual", "me da igual", "cualquiera"]) {
    const anyGender = parseAdvisorMessage(answer, parse("un regalo"));
    assert.equal(anyGender.gender, undefined, answer);
    assert.equal(evaluateAdvisor(list, anyGender).matches.length, 2, answer);
  }
});

test("eligibility follows new catalog entries, collection and size", () => {
  const list = [
    product({ id: 1, collection: "regular", size: "105ml" }),
    product({ id: 2, collection: "arabic", size: "120ml" }),
    product({ id: 3, collection: "arabe", size: "130ml" }),
    product({ id: 4, collection: "jacques", size: "50ml" }),
    product({ id: 5, collection: "home" }), product({ id: 6, collection: "probador" }),
    product({ id: 7, collection: "mini" }), product({ id: 8, size: "consultar" }),
    product({ id: 9, size: "90ml" }), product({ id: 10, size: "100ml / 50ml" }),
    product({ id: 11, collection: "jacques", name: "Jacques Probador", size: "50ml" })
  ];
  assert.deepEqual(list.filter(isEligible).map(p => p.id), [1, 2, 3, 4]);
  assert.deepEqual(matches("55", list).map(m => m.perfume.id).sort(), [1, 2, 3, 4]);
  assert.equal(matches("home spray", list).length, 0);
});

test("corrections replace context, exclusions are hard only for declared notes", () => {
  const first = parse("40 verano masculino");
  const next = parseAdvisorMessage("no, mejor otoño y de 50", first);
  assert.equal(next.season, "autumn");
  assert.deepEqual(next.price, { kind: "max", amount: 50000 });
  assert.equal(next.gender, "masculino");
  assert.equal(first.season, "summer");
  assert.deepEqual(parse("no empalagoso").avoid, ["dulce"]);
  assert.deepEqual(parse("no empalagoso").excludedNotes, []);
  assert.deepEqual(parse("sin vainilla").profile, []);
  const noVanilla = product({ id: 2, notes: { top: ["Bergamota"], middle: [], base: [] } });
  assert.deepEqual(matches("sin vainilla", [product(), noVanilla]).map(m => m.perfume.id), [2]);
  assert.equal(matches("sin vainilla", [product({ notes: { top: [], middle: [], base: [] } })]).length, 0);
  assert.equal(matches("dulce para salir de noche en verano", [product()])[0].reason.toLowerCase().includes("vainilla"), true);
});

test("context matrix respects exact and inclusive bounds and deterministic evidence", () => {
  const contexts = ["verano", "primavera", "otoño", "invierno", "hace calor", "hace frío", "tarde casual",
    "almuerzo", "cita de día", "cita de noche", "oficina", "fiesta", "dulce", "sin vainilla", "no empalagoso"];
  const fresh = product({ id: 2, name: "Fresco", notes: { top: ["Bergamota"], middle: ["Lavanda"], base: ["Vetiver"] } });
  const sweet = product({ id: 3, name: "Dulce", notes: { top: ["Pera"], middle: ["Jazmín"], base: ["Vainilla", "Caramelo"] } });
  const list = [product(), fresh, sweet, product({ id: 4, price: 60000 })];
  for (const context of contexts) for (const price of ["55", "hasta 55"]) {
    const intent = parse(price + " " + context);
    const result = evaluateAdvisor(list, intent);
    assert.ok(result.matches.every(m => typeof m.perfume.price === "number" && m.perfume.price <= 55000), context);
    assert.deepEqual(result.matches.map(m => m.perfume.id), evaluateAdvisor([...list].reverse(), intent).matches.map(m => m.perfume.id));
    for (const match of result.matches) if (match.reasons.length) assert.ok(match.reason.includes("declara"));
  }
  assert.equal(matches("verano", [sweet, fresh])[0].perfume.id, fresh.id);
  assert.equal(matches("dulce para verano", [fresh, sweet])[0].perfume.id, sweet.id);
  assert.equal(matches("invierno pero hace calor", [sweet, fresh])[0].perfume.id, fresh.id);
});

test("unknown, sold-out, gender, name and changing prices remain honest", () => {
  const unknown = product({ id: 5, name: "Sin Datos", notes: { top: [], middle: [], base: [] }, supplierAvailability: "unknown" });
  const sold = product({ id: 6, supplierAvailability: "out-of-stock" });
  assert.equal(matches("verano", [unknown, sold]).length, 0);
  assert.equal(matches("55", [unknown, sold])[0].perfume.id, 5);
  assert.equal(matches("para hoy", [product()]).length, 0);
  assert.equal(matches("masculino", [product({ gender: "femenino" }), product({ id: 2, gender: "unisex" })])[0].perfume.id, 2);
  const named = parseAdvisorMessage("busco Sin Datos", undefined, [unknown]);
  assert.equal(named.name, "sin datos");
  assert.equal(recommendPerfumes([unknown], named)[0].perfume.id, 5);
  const changed = product({ price: 56000 });
  assert.equal(matches("55", [changed]).length, 0);
  assert.equal(matches("56", [changed])[0].perfume.price, 56000);
  assert.equal(matches("verano", [product({ notes: { top: ["Bergamota"], middle: [], base: [] }, supplierAvailability: "not-listed" })]).length, 0);
});

test("local catalog budget results follow current inventory", () => {
  const eligible = perfumes.filter(isEligible);
  for (const price of [40000, 55000]) {
    const result = matches(`${price / 1000} verano`, perfumes);
    assert.ok(result.every(m => typeof m.perfume.price === "number" && m.perfume.price <= price && m.reasons.length > 0));
    if (!eligible.some(p => typeof p.price === "number" && p.price <= price)) assert.equal(result.length, 0);
  }
  // The "$40.000 verano" chip used to return nothing because 40000 was read as an exact price.
  assert.ok(matches("$40.000 verano", perfumes).length > 0);
});

test("standalone searches clear old filters while explicit follow-ups retain them", () => {
  const first = parse("40 verano");
  for (const query of ["verano", "Dame opciones para el verano", "Para una fiesta", "Verano hombre", "Para una noche"]) {
    const next = parseAdvisorMessage(query, first);
    assert.equal(next.price, undefined, query);
    assert.ok(next.context.length, query);
  }
  const priced = parse("55 verano masculino");
  const followUp = parseAdvisorMessage("y para una cita", priced);
  assert.deepEqual(followUp.price, priced.price);
  assert.equal(followUp.gender, "masculino");
  assert.equal(followUp.season, "summer");
  assert.equal(followUp.occasion, "date");
  const changed = parseAdvisorMessage("no, mejor invierno", parse("55 verano hace calor"));
  assert.equal(changed.season, "winter");
  assert.equal(changed.climate, undefined);
  assert.deepEqual(changed.price, { kind: "max", amount: 55000 });
  assert.equal(parseAdvisorMessage("y hace frío", priced).season, undefined);
});

test("season labels outweigh isolated fresh notes and exclude conflicting seasons", () => {
  const citrus = product({ id: 20, name: "Cítrico", description: "Temporada ideal: Primavera — Verano.",
    notes: { top: ["Bergamota"], middle: ["Lavanda"], base: ["Cedro"] } });
  const winter = product({ id: 21, name: "Cálido", description: "Temporada ideal: Otoño — Invierno.",
    notes: { top: ["Bergamota"], middle: ["Lavanda"], base: ["Vainilla", "Ámbar"] } });
  const tropical = product({ id: 22, name: "Tropical", description: "Se recomienda para primavera y verano.",
    notes: { top: ["Mango", "Piña", "Bergamota"], middle: ["Coco"], base: ["Ámbar"] } });
  const summer = matches("verano hombre", [winter, citrus, tropical]);
  assert.deepEqual(summer.map(m => m.perfume.id).sort(), [20, 22]);
  assert.ok(summer.every(m => m.reasons.some(reason => reason.includes("temporada"))));
  assert.equal(matches("invierno", [citrus, winter])[0].perfume.id, 21);
  const catalogSummer = matches("55 verano", perfumes);
  assert.ok(catalogSummer.some(m => m.perfume.name === "Summer Bomb 100ml"));
  assert.ok(!catalogSummer.some(m => m.perfume.name === "Naxus 100ml"));
  assert.ok(!matches("verano hombre", perfumes).some(m => m.perfume.gender === "femenino"));
});

test("plural gender requests never return the opposite catalog gender", () => {
  const female = product({ id: 30, gender: "femenino", description: "Temporada ideal: Verano." });
  const male = product({ id: 31, gender: "masculino", description: "Temporada ideal: Verano." });
  const unisex = product({ id: 32, gender: "unisex", description: "Temporada ideal: Verano." });
  for (const query of ["perfumes para el verano masculinos", "verano hombres", "noche de verano para caballeros"]) {
    const intent = parse(query);
    assert.equal(intent.gender, "masculino", query);
    assert.deepEqual(matches(query, [female, male, unisex]).map(m => m.perfume.id).sort(), [31, 32], query);
  }
  assert.equal(parse("para el verano").gender, undefined);
  assert.equal(parse("perfumes femeninos").gender, "femenino");
});

test("singular and plural gender words filter night searches", () => {
  for (const query of ["Perfume de noche de mujer", "noche para mujeres", "perfumes femeninos de noche", "noche para ella"]) {
    const intent = parse(query);
    assert.equal(intent.gender, "femenino", query);
    const result = evaluateAdvisor(perfumes, intent);
    assert.ok(result.matches.length > 0, query);
    assert.ok(result.matches.every(m => m.perfume.gender !== "masculino"), query);
  }
  for (const query of ["noche para un varón", "noche para varones", "noche para hombre"]) {
    assert.equal(parse(query).gender, "masculino", query);
  }
});

test("combined searches require separate evidence for each requested context", () => {
  const summerOnly = product({ id: 40, name: "Verano", gender: "masculino",
    description: "Temporada ideal: Verano.",
    notes: { top: ["Bergamota", "Limón"], middle: ["Menta"], base: [] } });
  const partyOnly = product({ id: 41, name: "Fiesta", gender: "masculino",
    notes: { top: ["Canela"], middle: ["Azafrán"], base: ["Vainilla", "Ámbar"] } });
  const both = product({ id: 42, name: "Combinado", gender: "masculino",
    description: "Temporada ideal: Primavera - Verano.",
    notes: { top: ["Bergamota", "Limón"], middle: ["Menta"], base: ["Sándalo", "Ámbar"] } });
  const list = [summerOnly, partyOnly, both];
  const party = matches("verano para una fiesta masculino", list);
  assert.deepEqual(party.map(m => m.perfume.id), [42]);
  assert.ok(party[0].reasons.some(r => r.startsWith("Clima:")));
  assert.ok(party[0].reasons.some(r => r.startsWith("Ocasión:")));
  const night = matches("noche de verano masculino", list);
  assert.deepEqual(night.map(m => m.perfume.id), [42]);
  assert.ok(night[0].reasons.some(r => r.startsWith("Momento:")));
  const priced = matches("55 verano para fiesta masculino", [...list, product({ ...both, id: 43, price: 60000 })]);
  assert.deepEqual(priced.map(m => m.perfume.id), [42]);
  const newArrival = product({ ...both, id: 44, name: "Ingreso nuevo" });
  assert.ok(matches("verano para fiesta masculino", [...list, newArrival]).some(m => m.perfume.id === 44));
});
