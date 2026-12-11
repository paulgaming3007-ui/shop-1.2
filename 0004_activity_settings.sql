-- 0004: activity tracking and settings
create type activity_kind as enum
  ('login','logout','login_failed','register','view_product','add_to_cart',
   'remove_from_cart','apply_discount','checkout_started','purchase','refund');

create table customer_activity (
  id           bigint generated always as identity primary key,
  customer_id  uuid references customers(id) on delete cascade,
  session_id   uuid references sessions(id) on delete set null,
  kind         activity_kind not null,
  product_id   uuid references products(id) on delete set null,
  order_id     uuid references orders(id) on delete set null,
  meta         jsonb not null default '{}'::jsonb,
  dedupe_key   text,                       -- prevents duplicate events (e.g. view_product within 60s)
  created_at   timestamptz not null default now()
);
create index on customer_activity (created_at desc);
create index on customer_activity (customer_id, created_at desc);
create unique index customer_activity_dedupe on customer_activity (dedupe_key) where dedupe_key is not null;

create table shop_settings (
  id                    boolean primary key default true check (id),   -- single-row table
  shop_name             text not null default 'Mason Shop',
  currency              char(3) not null default 'EUR',
  flat_shipping_cents   integer not null default 500,
  free_shipping_over_cents integer,
  session_days          integer not null default 30 check (session_days between 1 and 365),
  online_window_seconds integer not null default 120,
  activity_retention_days integer not null default 90,
  privacy_notice        text not null default 'We record logins and shop activity (viewed products, cart changes, orders) only to operate this private shop. Data is kept for the retention period set by the host.'
);
insert into shop_settings default values;
