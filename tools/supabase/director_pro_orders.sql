-- DRAF — belum dijalankan. Jadual salinan order Pro Edit Director (studio CapCut) dalam Supabase swdbot.io.
-- Hanya service_role (kunci pelayan Director) boleh baca/tulis: RLS dihidupkan tanpa polisi.
create table if not exists public.director_pro_orders (
  job_id      bigint primary key,
  template    text,
  title       text,
  clips       int,
  tries       int not null default 0,
  status      text not null,
  progress    numeric,
  message     text,
  result_url  text,
  credits     numeric,
  created_at  timestamptz not null,
  updated_at  timestamptz not null,
  synced_at   timestamptz not null default now()
);
create index if not exists director_pro_orders_status_idx on public.director_pro_orders (status, created_at);
alter table public.director_pro_orders enable row level security;
revoke all on public.director_pro_orders from anon, authenticated;
