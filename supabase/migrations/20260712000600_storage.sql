-- 0006 storage: private voice-memos bucket, owner-only access on every operation.
-- Path convention: '{user_id}/{memo_id}.webm' - folder name must equal auth.uid().

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-memos', 'voice-memos', false,
  10485760, -- 10 MB per file
  array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg']
)
on conflict (id) do nothing;

create policy "memos owner insert" on storage.objects
  for insert with check (
    bucket_id = 'voice-memos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "memos owner select" on storage.objects
  for select using (
    bucket_id = 'voice-memos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "memos owner update" on storage.objects
  for update using (
    bucket_id = 'voice-memos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "memos owner delete" on storage.objects
  for delete using (
    bucket_id = 'voice-memos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
