-- 0006: product image bucket. Public read (images are shown in the shop); writes only via service role.
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;
