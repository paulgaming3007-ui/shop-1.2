-- 0003: discounts, carts, orders, payments
create type discount_kind as enum
  ('percent','fixed','free_shipping','free_product');

create table discount_codes (
  id               uuid primary key default gen_random_uuid(),
  code_hash        text unique,           -- null for automatic/rank benefits; HMAC of the code otherwise
  code_display     text,                  -- host-visible label only
  kind             discount_kind not null,
  percent_off      numeric(5,2) check (percent_off is null or percent_off between 0 and 100),  -- 100 = fully free
  amount_off_cents integer check (amount_off_cents is null or amount_off_cents >= 0),
  free_variant_id  uuid references product_variants(id) on delete set null,
  min_order_cents  integer not null default 0,
  starts_at        timestamptz,
  expires_at       timestamptz,
  max_redemptions  integer check (max_redemptions is null or max_redemptions > 0),
  max_per_customer integer check (max_per_customer is null or max_per_customer > 0),
  redemption_count integer not null default 0,
  customer_id      uuid references customers(id) on delete cascade,   -- individual restriction
  required_rank    membership_rank,                                   -- rank-specific benefit
  stackable        boolean not null default false,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  check (
    (kind = 'percent' and percent_off is not null) or
    (kind = 'fixed' and amount_off_cents is not null) or
    (kind = 'free_product' and free_variant_id is not null) or
    (kind = 'free_shipping')
  )
);

create table discount_products (   -- if rows exist, the discount applies only to these products
  discount_id uuid not null references discount_codes(id) on delete cascade,
  product_id  uuid not null references products(id) on delete cascade,
  primary key (discount_id, product_id)
);

create table carts (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null unique references customers(id) on delete cascade,  -- one persistent cart each
  updated_at   timestamptz not null default now()
);

create table cart_items (
  id          uuid primary key default gen_random_uuid(),
  cart_id     uuid not null references carts(id) on delete cascade,
  variant_id  uuid not null references product_variants(id) on delete cascade,
  quantity    integer not null check (quantity between 1 and 99),
  added_at    timestamptz not null default now(),
  unique (cart_id, variant_id)
);

create type order_status as enum
  ('pending_payment','paid','fulfilled','cancelled','refunded','partially_refunded');

create sequence order_number_seq start 1001;

create table orders (
  id                 uuid primary key default gen_random_uuid(),
  order_number       bigint not null unique default nextval('order_number_seq'),
  customer_id        uuid not null references customers(id) on delete restrict,
  status             order_status not null default 'pending_payment',
  idempotency_key    text not null,
  subtotal_cents     integer not null check (subtotal_cents >= 0),
  discount_cents     integer not null default 0 check (discount_cents >= 0),
  shipping_cents     integer not null default 0 check (shipping_cents >= 0),
  total_cents        integer not null check (total_cents >= 0),
  currency           char(3) not null default 'EUR',
  discount_code_id   uuid references discount_codes(id) on delete set null,
  rank_at_purchase   membership_rank not null,
  shipping_address   jsonb,
  stock_reserved_until timestamptz,
  paid_at            timestamptz,
  created_at         timestamptz not null default now(),
  unique (customer_id, idempotency_key)
);
create index on orders (customer_id, created_at desc);
create index on orders (status, created_at desc);

create table order_items (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references orders(id) on delete cascade,
  variant_id        uuid references product_variants(id) on delete set null,
  product_name      text not null,       -- snapshots, so later edits never rewrite history
  variant_name      text not null,
  unit_price_cents  integer not null check (unit_price_cents >= 0),
  quantity          integer not null check (quantity > 0),
  is_free_gift      boolean not null default false
);
create index on order_items (order_id);

create type payment_status as enum
  ('created','approved','captured','failed','cancelled','refunded','partially_refunded');

create table payments (
  id                 uuid primary key default gen_random_uuid(),
  order_id           uuid not null references orders(id) on delete cascade,
  provider           text not null default 'paypal',
  provider_order_id  text not null,          -- PayPal order id
  provider_capture_id text,
  status             payment_status not null default 'created',
  amount_cents       integer not null check (amount_cents >= 0),
  currency           char(3) not null,
  raw_last_response  jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (provider, provider_order_id),
  unique (provider, provider_capture_id)
);
create index on payments (order_id);

create table refunds (
  id                 uuid primary key default gen_random_uuid(),
  payment_id         uuid not null references payments(id) on delete cascade,
  order_id           uuid not null references orders(id) on delete cascade,
  provider_refund_id text unique,
  amount_cents       integer not null check (amount_cents > 0),
  reason             text,
  created_by         uuid references host_accounts(id) on delete set null,
  created_at         timestamptz not null default now()
);

create table discount_redemptions (
  id           uuid primary key default gen_random_uuid(),
  discount_id  uuid not null references discount_codes(id) on delete cascade,
  customer_id  uuid not null references customers(id) on delete cascade,
  order_id     uuid not null unique references orders(id) on delete cascade,
  created_at   timestamptz not null default now()
);
create index on discount_redemptions (discount_id, customer_id);

-- Idempotent webhook processing: a provider event id can be inserted only once.
create table webhook_events (
  id           uuid primary key default gen_random_uuid(),
  provider     text not null,
  event_id     text not null,
  event_type   text not null,
  received_at  timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, event_id)
);
