# Red Yves Refresh and Fragrance Advisor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Refresh the supplier catalog without wiping curated products, and add a no-API conversational advisor whose ranked recommendations learn from owner feedback.

**Architecture:** Use the existing Red Yves importer and non-destructive Supabase reconciliation. Add a pure local parser/scorer over the current catalog, a responsive chat panel, and a small Supabase feedback store protected by admin authentication/RLS.

**Tech Stack:** React, TypeScript, Vite, Supabase, existing Red Yves API importer, Vercel.

---

### Task 1: Refresh supplier data safely

**Files:** `scripts/import-redyves.ts`, `scripts/sync-catalog-to-supabase.ts`, generated `src/data/yves*.ts`, `scripts/redyves-manifest.json`.

- [ ] Preserve the existing `--fragrances-only` additions and image manifest.
- [ ] Re-import current available supplier records and images; inspect counts and missing fields.
- [ ] Add non-destructive remote reconciliation that updates matching supplier rows and inserts new rows while preserving featured/custom records.
- [ ] Apply the catalog delta to the connected catalog only after confirming the linked environment is the intended catalog.

### Task 2: Implement rules-based advisor

**Files:** create `src/advisor/intent.ts`, `src/advisor/recommend.ts`, `src/components/PerfumeAdvisor.tsx`; modify `src/App.tsx` and `src/index.css`.

- [ ] Parse Spanish aliases for gender, season/climate, occasion, scent profile, notes, budget, and home-product requests.
- [ ] Preserve multi-turn preferences and ask one useful clarification when a required dimension is missing.
- [ ] Rank current products from existing fields, explaining only evidence found in the product record; return a clear fallback when data or query terms are insufficient.
- [ ] Add the mobile-first advisor panel and product links; show owner feedback controls only for an authenticated admin.

### Task 3: Persist owner learning

**Files:** create `src/data/advisorFeedbackRepository.ts`, add SQL to `supabase/schema.sql`, modify `src/types/index.ts` and recommendation scoring.

- [ ] Store product key, normalized query context, signal (`fit`, `no_fit`, `sold`), optional private note, and timestamp.
- [ ] Keep raw feedback and notes admin-only; expose only the minimal aggregate scores needed by public recommendations.
- [ ] Use a stable product key derived from source line/name/size so refreshes and reordered IDs do not lose feedback.
- [ ] Continue base recommendations when feedback is unavailable.

### Task 4: Verify and publish

**Files:** deployment configuration only if required.

- [ ] Build the app and manually verify representative queries, catalog loading, product detail links, and admin-only controls.
- [ ] Confirm Vercel project context and Supabase target before syncing or production deployment.
- [ ] Publish the finished build and report the deployed URL and remaining limitations.
