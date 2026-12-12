-- Аналитика: повод, категория букета, дата повода, получатель, напоминания.
-- Запустите в Supabase: SQL Editor → New query → вставить → Run. Можно запускать повторно.
alter table public.orders add column if not exists occasion text default '';
alter table public.orders add column if not exists category text default '';
alter table public.orders add column if not exists event_date date;
alter table public.orders add column if not exists recipient text default '';
alter table public.orders add column if not exists reminded_year int;
alter table public.settings add column if not exists cost_alert_pct numeric not null default 50;
