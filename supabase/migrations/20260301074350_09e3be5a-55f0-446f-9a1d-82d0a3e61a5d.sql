
-- Fix storage bucket RLS: scope attachments to user-owned paths, task-attachments to business members

-- Drop overly permissive existing policies
DROP POLICY IF EXISTS "Authenticated users can read attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can read task-attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload task-attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete task-attachments" ON storage.objects;
-- Also drop any generic variants that may exist
DROP POLICY IF EXISTS "Allow authenticated read" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated upload" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated delete" ON storage.objects;

-- ── attachments bucket (chat attachments): user-scoped by folder ──
CREATE POLICY "chat_attachments_select"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'attachments'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "chat_attachments_insert"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'attachments'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "chat_attachments_delete"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'attachments'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- ── task-attachments bucket: business-scoped ──
CREATE POLICY "task_attachments_select"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'task-attachments'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] = (
    SELECT business_id::text FROM public.profiles WHERE id = auth.uid() LIMIT 1
  )
);

CREATE POLICY "task_attachments_insert"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'task-attachments'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] = (
    SELECT business_id::text FROM public.profiles WHERE id = auth.uid() LIMIT 1
  )
);

CREATE POLICY "task_attachments_update"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'task-attachments'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] = (
    SELECT business_id::text FROM public.profiles WHERE id = auth.uid() LIMIT 1
  )
);

CREATE POLICY "task_attachments_delete"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'task-attachments'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] = (
    SELECT business_id::text FROM public.profiles WHERE id = auth.uid() LIMIT 1
  )
);
