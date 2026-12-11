-- 0002: catalog and inventory
create table categories (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique,
  name       text not null,
  sort_order integer not null default 0
);

create table products (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          text not null,
  description   text not null default '',
  category_id   uuid references categories(id) on delete set null,
  base_price_cents integer not null check (base_price_cents >= 0),
  sale_percent  numeric(5,2) check (sale_percent is null or sale_percent between 0 and 100),
  is_published  boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index on products (category_id);
create index on products (is_published);

create table product_images (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references products(id) on delete cascade,
  storage_path text not null,               -- path in the private-write / public-read 'product-images' bucket
  alt         text not null default '',
  sort_order  integer not null default 0
);
create index on product_images (product_id, sort_order);

-- Every product has at least one variant (a "default" variant for simple products).
create table product_variants (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references products(id) on delete cascade,
  sku             text unique,
  name            text not null default 'Default',   -- e.g. "M / Black"
  options         jsonb not null default '{}'::jsonb,
  price_cents     integer check (price_cents is null or price_cents >= 0),  -- null = product base price
  stock_quantity  integer not null default 0 check (stock_quantity >= 0),
  reserved_quantity integer not null default 0 check (reserved_quantity >= 0),
  is_available    boolean not null default true,
  sort_order      integer not null default 0,
  check (reserved_quantity <= stock_quantity)
);
create index on product_variants (product_id);

create table stock_movements (
  id          bigint generated always as identity primary key,
  variant_id  uuid not null references product_variants(id) on delete cascade,
  delta       integer not null,
  reason      text not null,               -- 'host_adjust','order_paid','order_cancelled','refund_restock'
  order_id    uuid,
  actor_host_id uuid references host_accounts(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index on stock_movements (variant_id, created_at desc);
