-- 0001: identity, access codes, sessions, login attempts
create extension if not exists pgcrypto;
create extension if not exists citext;

create type membership_rank as enum
  ('bronze','silver','gold','platinum','emerald','diamond','black_diamond','royal');

create table membership_ranks (
  rank              membership_rank primary key,
  position          smallint not null unique,
  min_spend_cents   integer not null check (min_spend_cents >= 0),
  discount_percent  numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  free_shipping     boolean not null default false
);
insert into membership_ranks (rank, position, min_spend_cents, discount_percent, free_shipping) values
  ('bronze',1,0,0,false),('silver',2,10000,2,false),('gold',3,30000,4,false),
  ('platinum',4,75000,6,true),('emerald',5,150000,8,true),('diamond',6,300000,10,true),
  ('black_diamond',7,600000,12,true),('royal',8,1200000,15,true);

create table host_accounts (
  id             uuid primary key default gen_random_uuid(),
  email          citext not null unique,
  password_hash  text not null,          -- PBKDF2-SHA256 via WebCrypto, format: iterations$salt$hash
  display_name   text not null,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

create table customers (
  id                  uuid primary key default gen_random_uuid(),
  first_name          text not null,
  last_name           text not null,
  first_name_norm     text not null,
  last_name_norm      text not null,
  rank                membership_rank not null default 'bronze',
  rank_locked         boolean not null default false,  -- true = host set rank manually, no auto change
  qualifying_spend_cents integer not null default 0 check (qualifying_spend_cents >= 0),
  is_blocked          boolean not null default false,
  created_at          timestamptz not null default now(),
  last_login_at       timestamptz,
  unique (first_name_norm, last_name_norm)
);

create table access_codes (
  id                 uuid primary key default gen_random_uuid(),
  code_hash          text not null unique,   -- HMAC-SHA256(code, pepper), hex. Plaintext is never stored.
  label              text,
  customer_id        uuid references customers(id) on delete cascade,  -- optional restriction
  restricted_first_norm text,
  restricted_last_norm  text,
  is_active          boolean not null default true,
  expires_at         timestamptz,
  max_uses           integer check (max_uses is null or max_uses > 0),
  use_count          integer not null default 0,
  created_by         uuid references host_accounts(id) on delete set null,
  created_at         timestamptz not null default now(),
  check ((restricted_first_norm is null) = (restricted_last_norm is null))
);
create index on access_codes (customer_id);

create type session_subject as enum ('customer','host');

create table sessions (
  id              uuid primary key default gen_random_uuid(),
  token_hash      text not null unique,       -- SHA-256 of the opaque cookie token
  subject_type    session_subject not null,
  customer_id     uuid references customers(id) on delete cascade,
  host_id         uuid references host_accounts(id) on delete cascade,
  access_code_id  uuid references access_codes(id) on delete set null,
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  expires_at      timestamptz not null,
  revoked_at      timestamptz,
  ip_hash         text,
  user_agent      text,
  check ((subject_type = 'customer' and customer_id is not null and host_id is null)
      or (subject_type = 'host' and host_id is not null and customer_id is null))
);
create index on sessions (customer_id) where revoked_at is null;
create index on sessions (host_id) where revoked_at is null;
create index on sessions (last_seen_at desc);

create table login_attempts (
  id                 bigint generated always as identity primary key,
  attempted_at       timestamptz not null default now(),
  kind               session_subject not null default 'customer',
  success            boolean not null,
  failure_reason     text,
  ip_hash            text not null,
  code_hash_prefix   text,                    -- first 8 hex chars only, for correlating abuse
  first_name_norm    text,
  last_name_norm     text,
  access_code_id     uuid references access_codes(id) on delete set null,
  customer_id        uuid references customers(id) on delete set null
);
create index on login_attempts (ip_hash, attempted_at desc);
create index on login_attempts (attempted_at desc);
create index on login_attempts (customer_id, attempted_at desc);
