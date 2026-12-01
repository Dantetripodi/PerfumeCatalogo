/**
 * Pushes the full local catalog (src/data) into the Supabase `perfumes` table.
 *
 * Supersedes scripts/migrate-to-supabase.ts, which carried its own inline copy
 * of the original 55 products and therefore cannot see the generated
 * src/data/yves*.ts files.
 *
 * Images are NOT uploaded to Supabase Storage. image_url keeps the repo-relative
 * path (/imagenes/...), so the photos are served by Vercel's CDN in production
 * and straight off disk in local dev — no Storage quota, no network needed to
 * see the catalog locally. Photos uploaded later through the admin panel store
 * absolute Storage URLs instead; both forms work as an <img src>.
 *
 * Required env (.env.local):
 *   SUPABASE_URL               (or VITE_SUPABASE_URL)
 *   SUPABASE_SERVICE_ROLE_KEY  — secret service-role key, bypasses RLS
 *
 * Usage:
 *   npm run sync-catalog -- --dry-run   # report what would change, write nothing
 *   npm run sync-catalog -- --add-only  # insert local products missing remotely; preserve existing rows
 *   SYNC_FORCE=true npm run sync-catalog # wipe the table and reinsert
 */
import * as dotenv from "dotenv";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { perfumes } from "../src/data";
import type { Perfume } from "../src/types";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: join(ROOT, ".env.local") });

const DRY_RUN = process.argv.includes("--dry-run");
const ADD_ONLY = process.argv.includes("--add-only");
const RECONCILE = process.argv.includes("--reconcile");
const FORCE = process.env.SYNC_FORCE === "true";

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing env vars. Set SUPABASE_URL (or VITE_SUPABASE_URL) and " +
    "SUPABASE_SERVICE_ROLE_KEY in .env.local.\n" +
    "The service-role key is in Supabase → Settings → API → service_role (secret)."
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false },
});

interface PerfumeRowInsert {
  supplier_product_id: number | null;
  supplier_availability: NonNullable<Perfume["supplierAvailability"]>;
  name: string;
  brand: string;
  price: number | null;
  gender: string;
  category: string;
  size: string;
  image_url: string;
  description: string;
  notes: Perfume["notes"];
  collection: string;
  is_featured: boolean;
  variants: Perfume["variants"] | null;
  variant_label: string | null;
}

function toRow(perfume: Perfume): PerfumeRowInsert {
  return {
    supplier_product_id: perfume.supplierProductId ?? null,
    supplier_availability: perfume.supplierAvailability ?? "unknown",
    name: perfume.name,
    brand: perfume.brand,
    price: perfume.price === "Consultar" ? null : Number(perfume.price),
    gender: perfume.gender,
    category: perfume.category,
    size: perfume.size,
    image_url: perfume.image,
    description: perfume.description,
    notes: perfume.notes,
    collection: perfume.collection,
    is_featured: Boolean(perfume.isFeatured),
    variants: perfume.variants?.length ? perfume.variants : null,
    variant_label: perfume.variants?.length ? perfume.variantLabel ?? "Opciones" : null,
  };
}

function nameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function supplierIdFromImage(imageUrl: unknown): number | null {
  if (typeof imageUrl !== "string" || !imageUrl.startsWith("/imagenes/redyves/")) return null;
  const match = /-(\d+)\.(?:webp|jpe?g|png)$/i.exec(imageUrl);
  return match ? Number(match[1]) : null;
}

function supplierIdFromRow(row: { supplier_product_id?: number | null; image_url?: string | null }): number | null {
  return row.supplier_product_id ?? supplierIdFromImage(row.image_url);
}

async function main() {
  console.log("\n=== DTFragancias → Supabase catalog sync ===\n");

  const byCollection = perfumes.reduce<Record<string, number>>((acc, perfume) => {
    acc[perfume.collection] = (acc[perfume.collection] ?? 0) + 1;
    return acc;
  }, {});

  console.log(`Local catalog: ${perfumes.length} products`);
  for (const [collection, count] of Object.entries(byCollection).sort()) {
    console.log(`  ${collection.padEnd(10)} ${count}`);
  }

  // Every image_url must resolve under public/ or the card renders a fallback.
  const missingImages = perfumes.filter(
    perfume => perfume.image.startsWith("/") && !existsSync(join(ROOT, "public", perfume.image))
  );
  if (missingImages.length > 0) {
    console.log(`\n${missingImages.length} product(s) point at a file that is not in public/:`);
    for (const perfume of missingImages) console.log(`  - ${perfume.name} → ${perfume.image}`);
  }

  const { count: existing, error: countError } = await supabase
    .from("perfumes")
    .select("*", { count: "exact", head: true });

  if (countError) {
    console.error(`\nCould not read the perfumes table: ${countError.message}`);
    process.exit(1);
  }

  console.log(`\nRemote table: ${existing ?? 0} rows`);

  if (RECONCILE) {
    const { data: existingRows, error: rowsError } = await supabase
      .from("perfumes")
      .select("id,name,collection,is_featured,supplier_product_id,image_url,supplier_availability");
    if (rowsError || !existingRows) {
      console.error(`\nCould not read existing products: ${rowsError?.message ?? "unknown error"}`);
      process.exit(1);
    }

    const remoteByKey = new Map<string, typeof existingRows[number][]>();
    const remoteBySupplier = new Map<number, typeof existingRows[number][]>();
    for (const row of existingRows) {
      const productKey = `${String(row.collection ?? "")}:${nameKey(String(row.name ?? ""))}`;
      remoteByKey.set(productKey, [...(remoteByKey.get(productKey) ?? []), row]);
      const supplierProductId = supplierIdFromRow(row);
      if (supplierProductId) remoteBySupplier.set(supplierProductId, [...(remoteBySupplier.get(supplierProductId) ?? []), row]);
    }

    const updates: Array<{ id: number; row: PerfumeRowInsert }> = [];
    const inserts: PerfumeRowInsert[] = [];
    for (const perfume of perfumes) {
      const productKey = `${perfume.collection}:${nameKey(perfume.name)}`;
      const exactMatch = remoteByKey.get(productKey)?.shift();
      const match = exactMatch
        ?? (perfume.supplierProductId ? remoteBySupplier.get(perfume.supplierProductId)?.shift() : undefined);
      const row = toRow(perfume);
      if (match) {
        const nameMatches = remoteByKey.get(`${String(match.collection)}:${nameKey(String(match.name))}`);
        if (nameMatches) {
          const index = nameMatches.findIndex(candidate => candidate.id === match.id);
          if (index >= 0) nameMatches.splice(index, 1);
        }
        const matchSupplierId = supplierIdFromRow(match);
        if (matchSupplierId) {
          const supplierMatches = remoteBySupplier.get(matchSupplierId);
          if (supplierMatches) {
            const index = supplierMatches.findIndex(candidate => candidate.id === match.id);
            if (index >= 0) supplierMatches.splice(index, 1);
          }
        }
        updates.push({ id: Number(match.id), row: { ...row, is_featured: Boolean(match.is_featured) } });
      }
      else inserts.push(row);
    }

    // Preserve old supplier rows for reference, but make them non-orderable
    // when their source image identifies a product the refreshed catalog no
    // longer imports (including duplicate legacy rows for the same source ID).
    const staleSupplierRows = [...remoteByKey.values()].flat().filter(row => supplierIdFromRow(row) !== null);

    console.log(`\nReconcile: ${updates.length} updates, ${inserts.length} inserts, ${staleSupplierRows.length} supplier rows marked not-listed; ${existingRows.length - updates.length - staleSupplierRows.length} other remote rows kept.`);
    if (DRY_RUN) {
      console.log("Dry run — no rows were written.");
      return;
    }
    for (const update of updates) {
      const { error: updateError } = await supabase.from("perfumes")
        .update({ ...update.row, updated_at: new Date().toISOString() })
        .eq("id", update.id);
      if (updateError) {
        console.error(`Update failed for product ${update.id}: ${updateError.message}`);
        process.exit(1);
      }
    }
    for (let start = 0; start < inserts.length; start += 200) {
      const { error: insertError } = await supabase.from("perfumes").insert(inserts.slice(start, start + 200));
      if (insertError) {
        console.error(`Insert failed at row ${start}: ${insertError.message}`);
        process.exit(1);
      }
    }
    for (const row of staleSupplierRows) {
      if (row.supplier_availability === "not-listed") continue;
      const { error: staleError } = await supabase.from("perfumes")
        .update({ supplier_availability: "not-listed", updated_at: new Date().toISOString() })
        .eq("id", row.id);
      if (staleError) {
        console.error(`Could not mark stale supplier product ${row.id}: ${staleError.message}`);
        process.exit(1);
      }
    }
    console.log(`Reconcile complete: ${updates.length} updated, ${inserts.length} inserted, ${staleSupplierRows.length} supplier rows marked not-listed.`);
    return;
  }

  if (ADD_ONLY) {
    const { data: existingRows, error: rowsError } = await supabase
      .from("perfumes")
      .select("name");

    if (rowsError || !existingRows) {
      console.error(`\nCould not read existing product names: ${rowsError?.message ?? "unknown error"}`);
      process.exit(1);
    }

    const knownNames = new Set(existingRows.map(row => nameKey(String(row.name ?? ""))));
    const toInsert = perfumes.filter(perfume => {
      const key = nameKey(perfume.name);
      if (knownNames.has(key)) return false;
      knownNames.add(key);
      return true;
    });

    console.log(`\nAdd-only sync: ${toInsert.length} products missing remotely.`);
    if (DRY_RUN) {
      for (const perfume of toInsert) console.log(`  + ${perfume.name} (${perfume.collection})`);
      console.log("\nDry run — no rows were written.");
      return;
    }

    if (toInsert.length === 0) {
      console.log("\nCatalog already contains every local product.");
      return;
    }

    const rows = toInsert.map(toRow);
    const CHUNK = 200;
    let inserted = 0;
    for (let start = 0; start < rows.length; start += CHUNK) {
      const { error: insertError } = await supabase.from("perfumes").insert(rows.slice(start, start + CHUNK));
      if (insertError) {
        console.error(`  Insert failed at row ${start}: ${insertError.message}`);
        process.exit(1);
      }
      inserted += Math.min(CHUNK, rows.length - start);
      console.log(`  ${inserted}/${rows.length}`);
    }

    const { count: final, error: finalError } = await supabase
      .from("perfumes")
      .select("*", { count: "exact", head: true });
    if (finalError) {
      console.error(`\nRows were inserted, but the final count could not be read: ${finalError.message}`);
      process.exit(1);
    }
    console.log(`\nDone. Inserted ${inserted} new products; remote table now has ${final ?? "an unknown number of"} rows.`);
    return;
  }

  if (DRY_RUN) {
    console.log(`\nDry run — would replace ${existing ?? 0} remote rows with ${perfumes.length} local ones.`);
    return;
  }

  if ((existing ?? 0) > 0 && !FORCE) {
    console.error(
      `\nThe table already has ${existing} rows. Aborting so nothing is duplicated.\n` +
      "  Re-run with SYNC_FORCE=true to wipe and reinsert."
    );
    process.exit(1);
  }

  if ((existing ?? 0) > 0) {
    console.log(`\nSYNC_FORCE=true — deleting ${existing} existing rows...`);
    const { error: deleteError } = await supabase.from("perfumes").delete().gte("id", 0);
    if (deleteError) {
      console.error(`Delete failed: ${deleteError.message}`);
      process.exit(1);
    }
  }

  console.log("\nInserting...");
  const rows = perfumes.map(toRow);
  const CHUNK = 200;
  let inserted = 0;

  for (let start = 0; start < rows.length; start += CHUNK) {
    const chunk = rows.slice(start, start + CHUNK);
    const { error: insertError } = await supabase.from("perfumes").insert(chunk);

    if (insertError) {
      console.error(`  Insert failed at row ${start}: ${insertError.message}`);
      process.exit(1);
    }

    inserted += chunk.length;
    console.log(`  ${inserted}/${rows.length}`);
  }

  const { count: final } = await supabase
    .from("perfumes")
    .select("*", { count: "exact", head: true });

  console.log(`\nDone. Remote table now has ${final ?? 0} rows.`);
  if (final !== perfumes.length) {
    console.warn(`Expected ${perfumes.length} — check the output above.`);
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
