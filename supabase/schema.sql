-- =====================================================================
-- Finanças — esquema da base de dados (Supabase / PostgreSQL)
-- Cola tudo isto no Supabase: SQL Editor → New query → Run.
-- Pode ser corrido mais de uma vez sem estragar nada.
-- =====================================================================

-- Cada linha pertence a um utilizador (user_id). As regras de acesso
-- (Row Level Security) garantem que cada pessoa só vê e altera o que é seu.
-- A parte partilhada (tipo Splitwise) vive em tabelas próprias — perfis,
-- ligações entre pessoas e divisões — mais abaixo, em "PARTILHA".

create table if not exists public.accounts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  kind        text not null default 'bank',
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
  freq        text not null default 'monthly',
  day         smallint not null check (day between 1 and 31),
  next_date   date not null,
  paused      boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.transactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type          text not null,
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


-- =====================================================================
-- PARTILHA (v8): pessoas ligadas, despesas divididas e acertos de contas
-- =====================================================================

-- Tipos de movimento: os acertos (dinheiro recebido ou pago a outra pessoa)
-- mexem no saldo das contas mas não contam como receita nem despesa.
alter table public.transactions drop constraint if exists transactions_type_check;
alter table public.transactions add constraint transactions_type_check
  check (type in ('expense','income','transfer','settle_in','settle_out'));

-- Perfil público mínimo (nome e email), visível só para quem está ligado a ti
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  name       text not null default '' check (char_length(name) <= 40),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, lower(new.email), coalesce(left(new.raw_user_meta_data->>'name', 40), ''))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- perfis para quem já tinha conta
insert into public.profiles (id, email, name)
select id, lower(email), coalesce(left(raw_user_meta_data->>'name', 40), '') from auth.users
on conflict (id) do nothing;

-- Ligações entre duas pessoas: um pedido que a outra pessoa aceita
create table if not exists public.connections (
  id         uuid primary key default gen_random_uuid(),
  requester  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  addressee  uuid not null references auth.users(id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  constraint not_self check (requester <> addressee)
);
create unique index if not exists connections_pair
  on public.connections (least(requester, addressee), greatest(requester, addressee));

create or replace function public.is_connected(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.connections
                 where status = 'accepted'
                   and ((requester = a and addressee = b) or (requester = b and addressee = a)));
$$;

create or replace function public.knows(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.connections
                 where (requester = a and addressee = b) or (requester = b and addressee = a));
$$;

-- Pedir ligação pelo email. Se a outra pessoa já te tinha pedido, fica logo aceite.
create or replace function public.request_connection(target_email text) returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  other uuid;
  existing public.connections;
begin
  if me is null then raise exception 'NOT_SIGNED_IN'; end if;
  select id into other from auth.users where lower(email) = lower(trim(target_email));
  if other is null then raise exception 'NO_USER'; end if;
  if other = me then raise exception 'SELF'; end if;
  select * into existing from public.connections
   where (requester = me and addressee = other) or (requester = other and addressee = me);
  if found then
    if existing.status = 'pending' and existing.addressee = me then
      update public.connections set status = 'accepted' where id = existing.id;
      return 'accepted';
    end if;
    return 'exists_' || existing.status;
  end if;
  insert into public.connections (requester, addressee) values (me, other);
  return 'pending';
end $$;

revoke all on function public.request_connection(text) from public;
grant execute on function public.request_connection(text) to authenticated;

-- Divisões: cada linha diz "o devedor deve X ao credor".
--   kind = 'expense'    : o credor pagou uma despesa; amount é a parte do devedor
--   kind = 'settlement' : acerto; o credor é quem pagou o dinheiro ao devedor
-- Saldo entre A e B = soma(A credor de B) - soma(B credor de A).
create table if not exists public.splits (
  id             uuid primary key default gen_random_uuid(),
  created_by     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind           text not null check (kind in ('expense','settlement')),
  creditor       uuid not null references auth.users(id) on delete cascade,
  debtor         uuid not null references auth.users(id) on delete cascade,
  amount         bigint not null check (amount > 0),        -- cêntimos
  total          bigint check (total is null or total >= amount),
  description    text not null default '' check (char_length(description) <= 120),
  category_name  text not null default '' check (char_length(category_name) <= 40),
  category_color text not null default '' check (char_length(category_color) <= 9),
  date           date not null default current_date,
  created_at     timestamptz not null default now(),
  constraint split_not_self check (creditor <> debtor)
);
create index if not exists splits_creditor on public.splits (creditor);
create index if not exists splits_debtor on public.splits (debtor);

-- Ligação de um movimento pessoal à divisão (despesa dividida ou acerto registado na conta)
alter table public.transactions add column if not exists split_id uuid references public.splits(id) on delete set null;

-- Regras de acesso da partilha
alter table public.profiles enable row level security;
drop policy if exists "read own or connected" on public.profiles;
create policy "read own or connected" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.knows((select auth.uid()), id));
drop policy if exists "update own" on public.profiles;
create policy "update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

alter table public.connections enable row level security;
drop policy if exists "parties read" on public.connections;
create policy "parties read" on public.connections for select to authenticated
  using ((select auth.uid()) in (requester, addressee));
drop policy if exists "addressee accepts" on public.connections;
create policy "addressee accepts" on public.connections for update to authenticated
  using (addressee = (select auth.uid())) with check (addressee = (select auth.uid()) and status = 'accepted');
drop policy if exists "parties remove" on public.connections;
create policy "parties remove" on public.connections for delete to authenticated
  using ((select auth.uid()) in (requester, addressee));
-- só se pode mudar o estado (aceitar); os pedidos novos passam pela função request_connection
revoke insert, update on public.connections from authenticated;
grant update (status) on public.connections to authenticated;

alter table public.splits enable row level security;
drop policy if exists "parties read" on public.splits;
create policy "parties read" on public.splits for select to authenticated
  using ((select auth.uid()) in (creditor, debtor));
drop policy if exists "party creates" on public.splits;
create policy "party creates" on public.splits for insert to authenticated
  with check (created_by = (select auth.uid()) and (select auth.uid()) in (creditor, debtor)
              and public.is_connected(creditor, debtor));
drop policy if exists "creator edits" on public.splits;
create policy "creator edits" on public.splits for update to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()) and (select auth.uid()) in (creditor, debtor)
              and public.is_connected(creditor, debtor));
drop policy if exists "creator removes" on public.splits;
create policy "creator removes" on public.splits for delete to authenticated
  using (created_by = (select auth.uid()));

-- Um movimento só pode ligar-se a uma divisão em que a pessoa participa
create or replace function public.check_tx_refs() returns trigger
language plpgsql security invoker as $$
begin
  if not exists (select 1 from public.accounts where id = new.account_id and user_id = new.user_id)
     or (new.to_account_id is not null and not exists (select 1 from public.accounts where id = new.to_account_id and user_id = new.user_id))
     or (new.category_id is not null and not exists (select 1 from public.categories where id = new.category_id and user_id = new.user_id))
     or (new.split_id is not null and not exists (select 1 from public.splits where id = new.split_id and new.user_id in (creditor, debtor)))
  then raise exception 'Referência inválida';
  end if;
  return new;
end $$;

-- =====================================================================
-- IMPORTAÇÃO DE EXTRATOS (v9): regras de nomes de cada utilizador
-- =====================================================================
-- Os modelos de cada banco estão no código da aplicação (bancos.js) e são iguais para todos.
-- As regras ("quando a descrição contém X, chamar Y, categoria Z") são de cada pessoa.
create table if not exists public.import_rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pattern     text not null check (char_length(pattern) between 2 and 80),   -- texto em MAIÚSCULAS, sem acentos
  name        text not null default '' check (char_length(name) <= 60),
  category_id uuid references public.categories(id) on delete set null,
  ignore      boolean not null default false,                                -- não importar estes movimentos
  split_with  uuid references auth.users(id) on delete set null,             -- dividir automaticamente com esta pessoa
  split_pct   numeric(5,2) check (split_pct is null or (split_pct >= 0 and split_pct < 100)),  -- a minha parte (%)
  created_at  timestamptz not null default now(),
  constraint import_rules_unique unique (user_id, pattern)
);

alter table public.import_rules enable row level security;
drop policy if exists "own rows" on public.import_rules;
create policy "own rows" on public.import_rules for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
              and (category_id is null or exists (select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid())))
              and (split_with is null or public.is_connected((select auth.uid()), split_with)));

-- Cada movimento importado guarda a descrição original do banco e uma chave que impede duplicados
alter table public.transactions add column if not exists bank_desc text check (bank_desc is null or char_length(bank_desc) <= 200);
alter table public.transactions add column if not exists import_key text check (import_key is null or char_length(import_key) <= 300);
create unique index if not exists transactions_import_key on public.transactions (user_id, import_key);

-- =====================================================================
-- ENTIDADES (v10): onde compraste ou de quem recebeste (Continente, Pingo Doce…)
-- =====================================================================
create table if not exists public.entities (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  category_id uuid references public.categories(id) on delete set null,   -- categoria habitual
  created_at  timestamptz not null default now()
);
create unique index if not exists entities_user_name on public.entities (user_id, lower(name));

alter table public.entities enable row level security;
drop policy if exists "own rows" on public.entities;
create policy "own rows" on public.entities for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
              and (category_id is null or exists (select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid()))));

alter table public.transactions add column if not exists entity_id uuid references public.entities(id) on delete set null;
alter table public.recurring    add column if not exists entity_id uuid references public.entities(id) on delete set null;
alter table public.import_rules add column if not exists entity_id uuid references public.entities(id) on delete set null;
create index if not exists transactions_entity on public.transactions (entity_id);

-- Um movimento só pode usar contas, categorias, entidades e divisões da própria pessoa
create or replace function public.check_tx_refs() returns trigger
language plpgsql security invoker as $$
begin
  if not exists (select 1 from public.accounts where id = new.account_id and user_id = new.user_id)
     or (new.to_account_id is not null and not exists (select 1 from public.accounts where id = new.to_account_id and user_id = new.user_id))
     or (new.category_id is not null and not exists (select 1 from public.categories where id = new.category_id and user_id = new.user_id))
     or (new.entity_id is not null and not exists (select 1 from public.entities where id = new.entity_id and user_id = new.user_id))
     or (new.split_id is not null and not exists (select 1 from public.splits where id = new.split_id and new.user_id in (creditor, debtor)))
  then raise exception 'Referência inválida';
  end if;
  return new;
end $$;

-- Fixos e regras também só podem usar entidades da própria pessoa
create or replace function public.check_entity_owner() returns trigger
language plpgsql security invoker as $$
begin
  if new.entity_id is not null and not exists (select 1 from public.entities where id = new.entity_id and user_id = new.user_id)
  then raise exception 'Referência inválida';
  end if;
  return new;
end $$;
drop trigger if exists check_entity_owner on public.recurring;
create trigger check_entity_owner before insert or update on public.recurring for each row execute function public.check_entity_owner();
drop trigger if exists check_entity_owner on public.import_rules;
create trigger check_entity_owner before insert or update on public.import_rules for each row execute function public.check_entity_owner();

-- Conversão dos dados que já existiam (só faz alguma coisa da primeira vez):
-- 1) cada nome usado nas regras de importação passa a ser uma entidade, com a categoria da regra
insert into public.entities (user_id, name, category_id)
select distinct on (r.user_id, lower(trim(r.name))) r.user_id, left(trim(r.name), 60), r.category_id
from public.import_rules r
where not r.ignore and trim(r.name) <> ''
order by r.user_id, lower(trim(r.name)), r.created_at
on conflict do nothing;
-- 2) as regras ficam ligadas à entidade com o mesmo nome
update public.import_rules r set entity_id = e.id
from public.entities e
where r.entity_id is null and not r.ignore and e.user_id = r.user_id and lower(e.name) = lower(trim(r.name));
-- 3) os movimentos importados (cuja nota é o nome dado na importação) ficam ligados à entidade
update public.transactions t set entity_id = e.id
from public.entities e
where t.entity_id is null and t.import_key is not null and e.user_id = t.user_id and lower(e.name) = lower(trim(t.note));

-- =====================================================================
-- INVESTIMENTOS (v11): contas de investimento e o seu valor ao longo do tempo
-- =====================================================================
-- Tipos de conta: 'invest' = investimentos e aforro (XTB, Certificados de Aforro…)
alter table public.accounts drop constraint if exists accounts_kind_check;
alter table public.accounts add constraint accounts_kind_check
  check (kind in ('bank','cash','card','savings','meal','invest'));

-- Valor global de uma conta numa data (normalmente o último dia do mês).
-- O ganho é este valor menos o que lá foi posto até essa data (saldo inicial + reforços − levantamentos).
create table if not exists public.valuations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id  uuid not null references public.accounts(id) on delete cascade,
  date        date not null,
  value       bigint not null,                 -- cêntimos
  created_at  timestamptz not null default now(),
  constraint valuations_one_per_day unique (account_id, date)
);
alter table public.valuations enable row level security;
drop policy if exists "own rows" on public.valuations;
create policy "own rows" on public.valuations for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid())));

-- Regras de importação podem transformar um movimento numa transferência para/de outra conta tua
alter table public.import_rules add column if not exists transfer_account_id uuid references public.accounts(id) on delete set null;

create or replace function public.check_entity_owner() returns trigger
language plpgsql security invoker as $$
begin
  if (new.entity_id is not null and not exists (select 1 from public.entities where id = new.entity_id and user_id = new.user_id))
  then raise exception 'Referência inválida';
  end if;
  -- o campo transfer_account_id só existe nas regras: só é lido quando o gatilho corre nessa tabela
  if tg_table_name = 'import_rules' then
    if new.transfer_account_id is not null
       and not exists (select 1 from public.accounts where id = new.transfer_account_id and user_id = new.user_id)
    then raise exception 'Referência inválida';
    end if;
  end if;
  return new;
end $$;

-- =====================================================================
-- PESSOAS DE FORA (v13): dividir despesas com quem não usa a aplicação
-- =====================================================================
-- A pessoa é uma entidade tua (só tu a vês). Cada linha mexe no que essa pessoa te deve:
--   kind = 'share'   : a parte dela numa despesa que pagaste (amount > 0: fica a dever-te)
--   kind = 'payment' : um acerto (amount < 0: pagou-te; amount > 0: pagaste-lhe tu)
-- Saldo com a pessoa = soma de amount (> 0: deve-te; < 0: deves-lhe).
create table if not exists public.entity_shares (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entity_id      uuid not null references public.entities(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete cascade,
  kind           text not null check (kind in ('share','payment')),
  amount         bigint not null check (amount <> 0),   -- cêntimos, com sinal
  date           date not null default current_date,
  created_at     timestamptz not null default now()
);
create index if not exists entity_shares_tx on public.entity_shares (transaction_id);
create index if not exists entity_shares_entity on public.entity_shares (entity_id);

alter table public.entity_shares enable row level security;
drop policy if exists "own rows" on public.entity_shares;
create policy "own rows" on public.entity_shares for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.entities e where e.id = entity_id and e.user_id = (select auth.uid()))
              and (transaction_id is null or exists (select 1 from public.transactions t where t.id = transaction_id and t.user_id = (select auth.uid()))));

-- Regras de importação: "este movimento é um acerto com a pessoa da regra" (ex.: MB WAY do Rui)
alter table public.import_rules add column if not exists settles boolean not null default false;

-- =====================================================================
-- LISTA DE COMPRAS (v14): listas partilhadas com as pessoas da casa
-- =====================================================================
-- Uma lista pertence a quem a criou e é vista e editada por essa pessoa e por quem está ligado a ela
-- (as pessoas da casa, em Partilhado). Os artigos seguem a lista.
create table if not exists public.shopping_lists (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);

create table if not exists public.shopping_items (
  id         uuid primary key default gen_random_uuid(),
  list_id    uuid not null references public.shopping_lists(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  qty        text not null default '' check (char_length(qty) <= 20),
  section    text not null default '' check (char_length(section) <= 30),
  checked    boolean not null default false,
  checked_by uuid references auth.users(id) on delete set null,
  checked_at timestamptz,
  cleared    boolean not null default false,       -- já comprado e tirado da lista (fica para sugestões)
  added_by   uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists shopping_items_list on public.shopping_items (list_id);

create or replace function public.can_use_list(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shopping_lists s
                 where s.id = l and (s.owner = auth.uid() or public.is_connected(auth.uid(), s.owner)));
$$;

alter table public.shopping_lists enable row level security;
drop policy if exists "owner or household reads" on public.shopping_lists;
create policy "owner or household reads" on public.shopping_lists for select to authenticated
  using (owner = (select auth.uid()) or public.is_connected((select auth.uid()), owner));
drop policy if exists "owner creates" on public.shopping_lists;
create policy "owner creates" on public.shopping_lists for insert to authenticated
  with check (owner = (select auth.uid()));
drop policy if exists "owner or household renames" on public.shopping_lists;
create policy "owner or household renames" on public.shopping_lists for update to authenticated
  using (owner = (select auth.uid()) or public.is_connected((select auth.uid()), owner))
  with check (owner = (select auth.uid()) or public.is_connected((select auth.uid()), owner));
drop policy if exists "owner deletes" on public.shopping_lists;
create policy "owner deletes" on public.shopping_lists for delete to authenticated
  using (owner = (select auth.uid()));
-- o dono de uma lista não muda
revoke update on public.shopping_lists from authenticated;
grant update (name) on public.shopping_lists to authenticated;

alter table public.shopping_items enable row level security;
drop policy if exists "list members" on public.shopping_items;
create policy "list members" on public.shopping_items for all to authenticated
  using (public.can_use_list(list_id))
  with check (public.can_use_list(list_id));

-- =====================================================================
-- FIXOS DIVIDIDOS (v15): a divisão é criada sempre que o fixo é confirmado
-- =====================================================================
alter table public.recurring add column if not exists split_with uuid references auth.users(id) on delete set null;   -- alguém da casa
alter table public.recurring add column if not exists split_pct numeric(5,2) check (split_pct is null or (split_pct >= 0 and split_pct < 100));  -- a minha parte (%)
alter table public.recurring add column if not exists ext_shares jsonb not null default '[]'::jsonb;   -- pessoas de fora: [{"entity_id":…, "amount": cêntimos}]

-- =====================================================================
-- FREQUÊNCIAS (v16): quinzenal, trimestral e semestral
-- =====================================================================
-- v18: dividir fixos por valor (cada pessoa paga sempre o mesmo) em vez de percentagem
alter table public.recurring add column if not exists split_mode text check (split_mode is null or split_mode in ('pct','amount'));
alter table public.recurring add column if not exists split_amount bigint check (split_amount is null or split_amount > 0);   -- cêntimos que paga a pessoa da casa
alter table public.transactions add column if not exists split_mode text check (split_mode is null or split_mode in ('pct','amount'));   -- como foi dividido (para voltar a mostrar igual)

alter table public.recurring drop constraint if exists recurring_freq_check;
alter table public.recurring add constraint recurring_freq_check
  check (freq in ('weekly','biweekly','monthly','quarterly','semiannual','yearly'));

-- ---------------------------------------------------------------------
-- Sincronização em tempo real entre telemóvel e computador
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['accounts','categories','recurring','transactions','profiles','connections','splits','import_rules','entities','valuations','entity_shares','shopping_lists','shopping_items'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
