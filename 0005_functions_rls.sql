-- 0005: atomic business logic + row level security

-- Reserve stock for all items of an order in one transaction. Fails if any line cannot be satisfied.
create or replace function reserve_order_stock(p_order_id uuid, p_hold_minutes integer default 30)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select variant_id, sum(quantity) as qty from order_items
           where order_id = p_order_id and variant_id is not null group by variant_id loop
    update product_variants
       set reserved_quantity = reserved_quantity + r.qty
     where id = r.variant_id and is_available
       and stock_quantity - reserved_quantity >= r.qty;
    if not found then
      raise exception 'insufficient_stock:%', r.variant_id;
    end if;
  end loop;
  update orders set stock_reserved_until = now() + make_interval(mins => p_hold_minutes)
   where id = p_order_id;
end $$;

-- Convert reservations into real stock deduction after verified payment capture.
create or replace function commit_order_stock(p_order_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select variant_id, sum(quantity) as qty from order_items
           where order_id = p_order_id and variant_id is not null group by variant_id loop
    update product_variants
       set stock_quantity = stock_quantity - r.qty, reserved_quantity = reserved_quantity - r.qty
     where id = r.variant_id;
    insert into stock_movements (variant_id, delta, reason, order_id)
    values (r.variant_id, -r.qty, 'order_paid', p_order_id);
  end loop;
  update orders set stock_reserved_until = null where id = p_order_id;
end $$;

create or replace function release_order_stock(p_order_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not exists (select 1 from orders where id = p_order_id and status = 'pending_payment'
                 and stock_reserved_until is not null) then
    return;
  end if;
  for r in select variant_id, sum(quantity) as qty from order_items
           where order_id = p_order_id and variant_id is not null group by variant_id loop
    update product_variants set reserved_quantity = greatest(reserved_quantity - r.qty, 0)
     where id = r.variant_id;
  end loop;
  update orders set stock_reserved_until = null where id = p_order_id;
end $$;

-- Recompute qualifying spend (paid orders minus refunds) and auto-promote rank.
-- Refunded money never counts. Rank only moves automatically when it is not host-locked.
create or replace function recompute_customer_rank(p_customer_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare spend integer; new_rank membership_rank;
begin
  select coalesce(sum(o.total_cents),0)
       - coalesce((select sum(rf.amount_cents) from refunds rf
                   join orders o2 on o2.id = rf.order_id where o2.customer_id = p_customer_id),0)
    into spend
    from orders o
   where o.customer_id = p_customer_id
     and o.status in ('paid','fulfilled','partially_refunded','refunded');
  spend := greatest(spend, 0);
  select rank into new_rank from membership_ranks
   where min_spend_cents <= spend order by position desc limit 1;
  update customers
     set qualifying_spend_cents = spend,
         rank = case when rank_locked then rank else coalesce(new_rank,'bronze') end
   where id = p_customer_id;
end $$;

-- Atomic access-code consumption (guards max_uses against races).
create or replace function consume_access_code(p_code_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update access_codes set use_count = use_count + 1
   where id = p_code_id and is_active
     and (expires_at is null or expires_at > now())
     and (max_uses is null or use_count < max_uses);
  return found;
end $$;

-- Row Level Security: every table is locked. The app talks to Postgres only through
-- server routes using the service-role key, which bypasses RLS. With no policies,
-- the anon and authenticated roles (i.e. anyone holding the public API key) get nothing.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from anon, authenticated', t.tablename);
  end loop;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
