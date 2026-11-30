-- =====================================================================
-- Finanças — esquema da base de dados (Supabase / PostgreSQL)
-- Cola tudo isto no Supabase: SQL Editor → New query → Run.
-- Pode ser corrido mais de uma vez sem estragar nada.
-- =====================================================================

-- Cada linha pertence a um utilizador (user_id). As regras de acesso
-- (Row Level Security) garantem que cada pessoa só vê e altera o que é seu.
-- Mais tarde, a parte partilhada (tipo Splitwise) vai viver em tabelas
-- próprias de "grupos", sem misturar com as finanças pessoais.

create table if not exists public.accounts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  kind        text not null default 'bank' check (kind in ('bank','cash','card','savings','meal')),
  initial     bigint not null default 0,          -- saldo inicial, em cêntimos
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  type        text not null check (type in ('expense','income')),
  color       text not null default '#7f8c8d',
  icon        text,
  created_at  timestamptz not null default now()
);
-- (v3) ícone por categoria — para bases de dados criadas antes desta versão
alter table public.categories add column if not exists icon text;

create table if not exists public.recurring (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  type        text not null check (type in ('expense','income')),
  amount      bigint not null check (amount > 0), -- cêntimos
  category_id uuid references public.categories(id) on delete set null,
  account_id  uuid not null references public.accounts(id) on delete cascade,
  freq        text not null default 'monthly' check (freq in ('monthly','weekly','yearly')),
  day         smallint not null check (day between 1 and 31),
  next_date   date not null,
  paused      boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.transactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type          text not null check (type in ('expense','income','transfer')),
  amount        bigint not null check (amount > 0), -- cêntimos
  account_id    uuid not null references public.accounts(id) on delete restrict,
  to_account_id uuid references public.accounts(id) on delete restrict,
  category_id   uuid references public.categories(id) on delete set null,
  date          date not null default current_date,
  note          text not null default '' check (char_length(note) <= 120),
  recurring_id  uuid references public.recurring(id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint transfer_has_target check (type <> 'transfer' or (to_account_id is not null and to_account_id <> account_id)),
  constraint one_launch_per_date unique (recurring_id, date)
);

create index if not exists transactions_user_date on public.transactions (user_id, date desc);

-- ---------------------------------------------------------------------
-- Regras de acesso: cada pessoa só lê e escreve as suas próprias linhas
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['accounts','categories','recurring','transactions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Impede que um movimento aponte para a conta ou categoria de outra pessoa
create or replace function public.check_tx_refs() returns trigger
language plpgsql security invoker as $$
begin
  if not exists (select 1 from public.accounts where id = new.account_id and user_id = new.user_id)
     or (new.to_account_id is not null and not exists (select 1 from public.accounts where id = new.to_account_id and user_id = new.user_id))
     or (new.category_id is not null and not exists (select 1 from public.categories where id = new.category_id and user_id = new.user_id))
  then raise exception 'Referência inválida';
  end if;
  return new;
end $$;

drop trigger if exists check_tx_refs on public.transactions;
create trigger check_tx_refs before insert or update on public.transactions
  for each row execute function public.check_tx_refs();

-- ---------------------------------------------------------------------
-- Sincronização em tempo real entre telemóvel e computador
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['accounts','categories','recurring','transactions'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
