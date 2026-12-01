-- DTFragancias — Supabase schema (Phase 1: add-supabase-perfume-crud)
-- Run this once in the Supabase SQL Editor.
-- Safe to re-run: uses "if not exists" / "drop policy if exists" guards.

-- 1) Perfumes table (RAW fields; the client still derives id/slug/tags via normalizePerfume)
create table if not exists public.perfumes (
  id           bigint generated always as identity primary key,
  supplier_product_id bigint,
  supplier_availability text not null default 'unknown' check (supplier_availability in ('available', 'out-of-stock', 'not-listed', 'unknown')),
  name         text        not null,
  brand        text        not null,
  price        numeric,                                   -- NULL means "Consultar"
  gender       text        not null check (gender in ('masculino', 'femenino', 'unisex')),
  category     text        not null,
  size         text        not null,
  image_url    text        not null,
  description  text        not null,
  notes        jsonb       not null default '{"top":[],"middle":[],"base":[]}'::jsonb,
  collection   text        not null check (collection in ('regular', 'mini', 'accesorio', 'arabe', 'arabic', 'home', 'jacques', 'probador')),
  is_featured  boolean     not null default false,        -- owner-controlled "Destacar"
  variants     jsonb,                                     -- [{code,name,inStock}] cuando el producto se vende en varias opciones
  variant_label text,                                     -- cómo llama el proveedor a la elección: "Difusores", "Jabones"…
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Run this if the table already exists (adds 'arabic' to the allowed collections):
alter table public.perfumes drop constraint if exists perfumes_collection_check;
alter table public.perfumes add constraint perfumes_collection_check
  check (collection in ('regular', 'mini', 'accesorio', 'arabe', 'arabic', 'home', 'jacques', 'probador'));

-- 2) Row Level Security: everyone can read, only logged-in admin can write
alter table public.perfumes enable row level security;

drop policy if exists "public read perfumes"  on public.perfumes;
drop policy if exists "admin insert perfumes" on public.perfumes;
drop policy if exists "admin update perfumes" on public.perfumes;
drop policy if exists "admin delete perfumes" on public.perfumes;

create policy "public read perfumes"
  on public.perfumes for select
  to anon, authenticated
  using (true);

create policy "admin insert perfumes"
  on public.perfumes for insert
  to authenticated
  with check (true);

create policy "admin update perfumes"
  on public.perfumes for update
  to authenticated
  using (true) with check (true);

create policy "admin delete perfumes"
  on public.perfumes for delete
  to authenticated
  using (true);

-- 3) Storage bucket for perfume photos (public read)
insert into storage.buckets (id, name, public)
values ('perfume-images', 'perfume-images', true)
on conflict (id) do nothing;

-- 4) Storage policies: public can view images, only admin can upload/change/delete
drop policy if exists "public read images"  on storage.objects;
drop policy if exists "admin write images"  on storage.objects;
drop policy if exists "admin update images" on storage.objects;
drop policy if exists "admin delete images" on storage.objects;

create policy "public read images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'perfume-images');

create policy "admin write images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'perfume-images');

create policy "admin update images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'perfume-images');

create policy "admin delete images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'perfume-images');

-- Run this if the table already exists (adds the variant columns):
alter table public.perfumes add column if not exists variants jsonb;
alter table public.perfumes add column if not exists variant_label text;
alter table public.perfumes add column if not exists supplier_product_id bigint;
alter table public.perfumes add column if not exists supplier_availability text not null default 'unknown';
alter table public.perfumes drop constraint if exists perfumes_supplier_availability_check;
alter table public.perfumes add constraint perfumes_supplier_availability_check
  check (supplier_availability in ('available', 'out-of-stock', 'not-listed', 'unknown'));

-- 5) Owner feedback for the rules-based fragrance advisor.
create table if not exists public.perfume_advisor_feedback (
  id bigint generated always as identity primary key,
  product_key text not null,
  context_key text not null,
  signal text not null check (signal in ('fit', 'no_fit', 'sold')),
  created_at timestamptz not null default now()
);

alter table public.perfume_advisor_feedback enable row level security;
drop policy if exists "admin records advisor feedback" on public.perfume_advisor_feedback;
create policy "admin records advisor feedback"
  on public.perfume_advisor_feedback for insert
  to authenticated
  with check (auth.uid() is not null);

create or replace function public.get_advisor_feedback_scores()
returns table(product_key text, context_key text, fit_count bigint, no_fit_count bigint, sold_count bigint)
language sql
stable
security definer
set search_path = ''
as $advisor$
  select f.product_key, f.context_key,
    count(*) filter (where f.signal = 'fit'),
    count(*) filter (where f.signal = 'no_fit'),
    count(*) filter (where f.signal = 'sold')
  from public.perfume_advisor_feedback f
  where f.created_at >= now() - interval '365 days'
  group by f.product_key, f.context_key;
$advisor$;

revoke all on function public.get_advisor_feedback_scores() from public;
grant execute on function public.get_advisor_feedback_scores() to anon, authenticated;
