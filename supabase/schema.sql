-- Coral Flowers CRM: схема базы и права доступа.
-- Запустите целиком в Supabase: SQL Editor → New query → вставить → Run.

create extension if not exists pgcrypto;

-- Бизнесы: свой магазин (Coral Flowers) и партнёры
create table if not exists public.businesses (
  id text primary key,                       -- 'coral', 'lotus', 'royal', 'fleur'
  name text not null,
  is_own boolean not null default false,     -- true только для Coral Flowers
  partner_pct numeric not null default 0 check (partner_pct between 0 and 100),
  delivered_by_default text not null default 'partner' check (delivered_by_default in ('coral','partner','none')),
  paid_to_default text not null default 'partner' check (paid_to_default in ('coral','partner')),
  color text,
  sort int not null default 0
);

insert into public.businesses (id, name, is_own, partner_pct, delivered_by_default, paid_to_default, sort) values
  ('coral', 'Coral Flowers',  true,  0,  'coral',   'coral',   0),
  ('lotus', 'Lotus Boutique', false, 50, 'coral',   'partner', 1),
  ('royal', 'Royal Roses',    false, 70, 'partner', 'partner', 2),
  ('fleur', 'Fleur Dior',     false, 70, 'partner', 'partner', 3)
on conflict (id) do nothing;

-- Профили пользователей: роль и бизнес партнёра
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'partner' check (role in ('admin','partner')),
  business_id text references public.businesses(id),
  created_at timestamptz not null default now()
);

-- Профиль создаётся сам при добавлении пользователя
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Заказы
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id text not null references public.businesses(id),
  date date not null default current_date,
  client text default '',
  phone text default '',
  total numeric not null default 0,          -- сколько заплатил клиент, с доставкой
  cost numeric not null default 0,           -- кост букета
  delivery numeric not null default 0,       -- стоимость доставки
  delivered_by text default 'partner' check (delivered_by in ('coral','partner','none')),
  paid_to text default 'partner' check (paid_to in ('coral','partner')),
  status text default 'done' check (status in ('new','work','done')),
  note text default '',
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_biz_date on public.orders (business_id, date);

-- Расходы (аренда, зарплаты и т.п.), только для своего магазина
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id text not null default 'coral' references public.businesses(id),
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  category text not null,
  amount numeric not null default 0,
  note text default '',
  created_at timestamptz not null default now()
);

-- Настройки (валюта)
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  currency text not null default '£'
);
insert into public.settings (id) values (1) on conflict do nothing;

-- Помощники для правил доступа
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
$$;
create or replace function public.my_business() returns text
language sql stable security definer set search_path = public as $$
  select business_id from profiles where id = auth.uid() and role = 'partner'
$$;

-- Правила доступа (Row Level Security)
alter table public.businesses enable row level security;
alter table public.profiles   enable row level security;
alter table public.orders     enable row level security;
alter table public.expenses   enable row level security;
alter table public.settings   enable row level security;

drop policy if exists biz_read on public.businesses;
create policy biz_read on public.businesses for select
  using (public.is_admin() or id = public.my_business());
drop policy if exists biz_admin on public.businesses;
create policy biz_admin on public.businesses for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists prof_read on public.profiles;
create policy prof_read on public.profiles for select
  using (id = auth.uid() or public.is_admin());
drop policy if exists prof_admin on public.profiles;
create policy prof_admin on public.profiles for update
  using (public.is_admin()) with check (public.is_admin());

-- Партнёр видит и правит только заказы своего бизнеса; суперадмин видит всё
drop policy if exists ord_admin on public.orders;
create policy ord_admin on public.orders for all
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists ord_partner on public.orders;
create policy ord_partner on public.orders for all
  using (business_id = public.my_business())
  with check (business_id = public.my_business());

drop policy if exists exp_admin on public.expenses;
create policy exp_admin on public.expenses for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists set_read on public.settings;
create policy set_read on public.settings for select using (auth.uid() is not null);
drop policy if exists set_admin on public.settings;
create policy set_admin on public.settings for update
  using (public.is_admin()) with check (public.is_admin());

-- Живые обновления заказов
do $$ begin
  alter publication supabase_realtime add table public.orders, public.expenses;
exception when others then null; end $$;

-- ПОСЛЕ того как вы зарегистрируете свой email, сделайте себя суперадмином:
-- update public.profiles set role = 'admin' where email = 'ВАШ_EMAIL';
-- Партнёра привяжите к магазину в приложении: Настройки → Пользователи.
alter table public.orders add column if not exists occasion text default '';
alter table public.orders add column if not exists category text default '';
alter table public.orders add column if not exists event_date date;
alter table public.orders add column if not exists recipient text default '';
alter table public.orders add column if not exists reminded_year int;
alter table public.settings add column if not exists cost_alert_pct numeric not null default 50;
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
