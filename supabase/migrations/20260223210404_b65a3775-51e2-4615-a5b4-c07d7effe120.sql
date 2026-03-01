-- Make attachments and task-attachments buckets private
UPDATE storage.buckets SET public = false WHERE id IN ('attachments', 'task-attachments');

-- Add read policy for signed URL access (SELECT needed for createSignedUrl)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Authenticated users can read attachments' AND tablename = 'objects') THEN
    CREATE POLICY "Authenticated users can read attachments"
    ON storage.objects FOR SELECT
    USING (bucket_id IN ('attachments', 'task-attachments') AND auth.role() = 'authenticated');
  END IF;
END $$;

-- Add delete policy if not exists
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Authenticated users can delete attachments' AND tablename = 'objects') THEN
    CREATE POLICY "Authenticated users can delete attachments"
    ON storage.objects FOR DELETE
    USING (bucket_id IN ('attachments', 'task-attachments') AND auth.role() = 'authenticated');
  END IF;
END $$;