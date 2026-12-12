-- Источник заказа, индекс доставки, выплаты партнёрам, цели, закупки на рынке, роли персонала.
-- Запустите в Supabase: SQL Editor → New query → вставить → Run. Можно запускать повторно.
alter table public.orders add column if not exists source text default '';
alter table public.orders add column if not exists postcode text default '';

-- Роли: admin (суперадмин), partner (партнёр), staff (администратор Coral), florist (флорист Coral)
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','partner','staff','florist'));
create or replace function public.my_business() returns text
language sql stable security definer set search_path = public as $$
  select business_id from profiles where id = auth.uid() and role in ('partner','staff','florist')
$$;
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

-- Выплаты по взаиморасчётам с партнёрами
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  business_id text not null references public.businesses(id),
  date date not null default current_date,
  amount numeric not null default 0,
  direction text not null default 'to_coral' check (direction in ('to_coral','to_partner')),
  note text default '',
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.payments enable row level security;
drop policy if exists pay_admin on public.payments;
create policy pay_admin on public.payments for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists pay_partner_read on public.payments;
create policy pay_partner_read on public.payments for select using (business_id = public.my_business() and public.my_role() = 'partner');

-- Цели на месяц
create table if not exists public.goals (
  month text primary key check (month ~ '^\d{4}-\d{2}$'),
  profit numeric not null default 0,
  revenue numeric not null default 0
);
alter table public.goals enable row level security;
drop policy if exists goals_admin on public.goals;
create policy goals_admin on public.goals for all using (public.is_admin()) with check (public.is_admin());

-- Закупки цветов на рынке (Coral)
create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  business_id text not null default 'coral' references public.businesses(id),
  date date not null default current_date,
  amount numeric not null default 0,
  note text default '',
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.purchases enable row level security;
drop policy if exists pur_admin on public.purchases;
create policy pur_admin on public.purchases for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists pur_staff on public.purchases;
create policy pur_staff on public.purchases for all using (business_id = public.my_business() and public.my_role() = 'staff') with check (business_id = public.my_business() and public.my_role() = 'staff');
