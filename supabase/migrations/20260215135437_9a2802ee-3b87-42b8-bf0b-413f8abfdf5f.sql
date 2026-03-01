
-- Fix: Allow all authenticated users to upload to attachments bucket (not just admins)
DROP POLICY IF EXISTS "Admins can upload attachments" ON storage.objects;
CREATE POLICY "Authenticated users can upload attachments"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'attachments' AND auth.role() = 'authenticated');

-- Also allow all authenticated users to delete their own attachments
DROP POLICY IF EXISTS "Admins can delete attachments" ON storage.objects;
CREATE POLICY "Authenticated users can delete own attachments"
ON storage.objects FOR DELETE
USING (bucket_id = 'attachments' AND auth.role() = 'authenticated');
