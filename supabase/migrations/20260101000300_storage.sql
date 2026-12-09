-- ============================================================================
-- Product image storage. Public read (catalogue photos), member-only writes.
-- Object keys are namespaced "<business_id>/<product_id>/<file>" so the owning
-- business is derivable from the path.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880,
        array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "product images are publicly readable" on storage.objects;
create policy "product images are publicly readable" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "members upload product images" on storage.objects;
create policy "members upload product images" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and app.is_business_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "members update product images" on storage.objects;
create policy "members update product images" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images'
         and app.is_business_member(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'product-images'
         and app.is_business_member(((storage.foldername(name))[1])::uuid));

drop policy if exists "members delete product images" on storage.objects;
create policy "members delete product images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images'
         and app.is_business_member(((storage.foldername(name))[1])::uuid));
