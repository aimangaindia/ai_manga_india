-- AI MANGA INDIA: reviews database. Run once in Supabase -> SQL Editor.
-- Security: Row Level Security is ON and there are NO public policies, so the public (anon) key cannot read or write
-- these tables. Only the server (api/*.py, using SUPABASE_SERVICE_KEY) can. Emails are never returned by the public API.
create extension if not exists pgcrypto;

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (char_length(customer_name) between 2 and 80),
  customer_email text,                                   -- private
  role text not null default '',
  service_category text not null,
  rating smallint not null check (rating between 1 and 5),
  review_title text not null default '',
  review_content text not null check (char_length(review_content) between 20 and 800),
  consent boolean not null default false check (consent),
  verification_status text not null default 'unverified' check (verification_status in ('unverified','verified')),
  moderation_status text not null default 'pending' check (moderation_status in ('pending','approved','rejected')),
  fingerprint text not null,                              -- sha256(email|text): blocks duplicate submissions
  ip_hash text,                                           -- salted hash, never the raw IP
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists reviews_fingerprint_key on public.reviews (fingerprint);
create index if not exists reviews_public_idx on public.reviews (moderation_status, created_at desc);
create index if not exists reviews_ip_idx on public.reviews (ip_hash, created_at);

create table if not exists public.review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews(id) on delete cascade,
  reason text not null,
  details text not null default '',
  ip_hash text,
  created_at timestamptz not null default now()
);

alter table public.reviews enable row level security;
alter table public.review_reports enable row level security;
revoke all on public.reviews from anon, authenticated;
revoke all on public.review_reports from anon, authenticated;
