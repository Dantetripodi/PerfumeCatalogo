/**
 * Searching, filtering and sorting the catalog — plain functions over plain
 * arrays, with no React and no data source.
 *
 * This is the part of the catalog that decides what a customer sees, so it is
 * kept free of hooks: it can be reasoned about, reused and tested by calling it
 * with an array and reading the result.
 */
import type { Perfume } from "../types";

export interface CatalogFilters {
  collection: string;
  line: string;
  gender: string;
  minPrice: string;
  maxPrice: string;
  sort: string;
}

export const EMPTY_FILTERS: CatalogFilters = {
  collection: "featured",
  line: "",
  gender: "",
  minPrice: "",
  maxPrice: "",
  sort: "featured",
};

/** Normalize accents and punctuation so names and notes work with everyday spelling. */
function foldSearch(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function searchFields(perfume: Perfume): string[] {
  return [
    perfume.name, perfume.brand, perfume.category, perfume.description,
    ...perfume.notes.top, ...perfume.notes.middle, ...perfume.notes.base, ...perfume.tags,
  ].map(foldSearch);
}

/** Match every word, even when the words appear in different fields. */
export function matchesSearch(perfume: Perfume, query: string): boolean {
  const words = foldSearch(query).split(" ").filter(Boolean);
  const fields = searchFields(perfume);
  return words.every(word => fields.some(field => field.includes(word)));
}

/** Prefer a product name or brand over a mention in a description. */
function searchScore(perfume: Perfume, query: string): number {
  const q = foldSearch(query);
  if (!q) return 0;
  const name = foldSearch(perfume.name);
  const brand = foldSearch(perfume.brand);
  const words = q.split(" ");
  return (name === q ? 100 : name.startsWith(q) ? 60 : 0)
    + (brand === q ? 30 : 0)
    + words.reduce((score, word) => score + (name.includes(word) ? 8 : brand.includes(word) ? 4 : 0), 0);
}

/** Search spans all products when the default featured view is active. */
export function collectionForSearch(collection: string, query: string): string {
  return query.trim() && collection === "featured" ? "all" : collection;
}

function matchesCollectionChip(perfume: Perfume, collection: string): boolean {
  if (collection === "all") return true;
  if (collection === "featured") return Boolean(perfume.isFeatured);
  if (collection === "consult") return perfume.stock === "consult";
  return perfume.collection === collection;
}

export function filterPerfumes(perfumes: Perfume[], filters: CatalogFilters, search: string): Perfume[] {
  const minPrice = Number(filters.minPrice);
  const maxPrice = Number(filters.maxPrice);
  const hasMin = Boolean(filters.minPrice) && !Number.isNaN(minPrice);
  const hasMax = Boolean(filters.maxPrice) && !Number.isNaN(maxPrice);

  return perfumes.filter(perfume => {
    if (search && !matchesSearch(perfume, search)) return false;
    if (filters.line && perfume.collection !== filters.line) return false;
    if (filters.gender && perfume.gender !== filters.gender) return false;
    if (!matchesCollectionChip(perfume, filters.collection)) return false;
    if (hasMin && !(typeof perfume.price === "number" && perfume.price >= minPrice)) return false;
    if (hasMax && !(typeof perfume.price === "number" && perfume.price <= maxPrice)) return false;
    return true;
  });
}

/** "Consultar" sorts last by price, since it has no comparable number. */
function numericPrice(price: Perfume["price"]): number {
  return typeof price === "number" ? price : Number.POSITIVE_INFINITY;
}

/** Weights the "Recomendados" ordering. Moved verbatim — tweaking it reorders the home grid. */
export function featuredScore(perfume: Perfume): number {
  let score = 0;

  if (perfume.isBestSeller) score += 5;
  if (perfume.isFeatured) score += 4;
  if (perfume.isNew) score += 3;
  if (perfume.category.includes("ambar") || perfume.category.includes("oriental")) score += 3;
  if (perfume.gender === "unisex") score += 2;
  if (typeof perfume.price !== "number") score += 1;
  if (perfume.id < 10 || perfume.id >= 3000) score += 1;

  return score;
}

export function sortPerfumes(perfumes: Perfume[], sort: string): Perfume[] {
  const sorted = [...perfumes];

  switch (sort) {
    case "price-asc":
      return sorted.sort((a, b) => numericPrice(a.price) - numericPrice(b.price));
    case "price-desc":
      return sorted.sort((a, b) => numericPrice(b.price) - numericPrice(a.price));
    case "name-asc":
      return sorted.sort((a, b) => a.name.localeCompare(b.name, "es"));
    case "brand-asc":
      return sorted.sort((a, b) => a.brand.localeCompare(b.brand, "es"));
    default:
      return sorted.sort((a, b) => featuredScore(b) - featuredScore(a));
  }
}

export function queryCatalog(perfumes: Perfume[], filters: CatalogFilters, search: string): Perfume[] {
  const filtered = filterPerfumes(perfumes, filters, search);
  if (foldSearch(search) && filters.sort === "featured") {
    return filtered.sort((a, b) => searchScore(b, search) - searchScore(a, search) || featuredScore(b) - featuredScore(a));
  }
  return sortPerfumes(filtered, filters.sort);
}
