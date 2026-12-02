-- 0005 billing: scaffolding only, feature-flagged OFF for v1 soft launch.
-- All writes come from the Stripe webhook via service role.

create table public.billing_customers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id text primary key, -- Stripe subscription id
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null,
  price_id text not null,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_user_idx on public.subscriptions (user_id);

create table public.donations (
  id bigint generated always as identity primary key,
  stripe_payment_intent text not null unique,
  amount_cents integer not null check (amount_cents > 0),
  email text,
  created_at timestamptz not null default now()
);

alter table public.billing_customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.donations enable row level security;

create policy "billing own read" on public.billing_customers
  for select using ((select auth.uid()) = user_id);
create policy "subscriptions own read" on public.subscriptions
  for select using ((select auth.uid()) = user_id);
-- donations: no policies; service role only.
