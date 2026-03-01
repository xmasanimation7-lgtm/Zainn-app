-- Add attachment support to tasks table
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS attachment_urls text[] DEFAULT '{}';

-- Create task-attachments storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('task-attachments', 'task-attachments', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for task-attachments bucket
CREATE POLICY "Admins can manage task attachments" ON storage.objects
  FOR ALL USING (
    bucket_id = 'task-attachments' 
    AND has_role(auth.uid(), 'admin')
  );

CREATE POLICY "Authenticated users can view task attachments" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'task-attachments' 
    AND auth.role() = 'authenticated'
  );

-- Update notifications table to ensure deep-linking fields exist
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'notifications' AND column_name = 'related_type'
  ) THEN
    ALTER TABLE public.notifications ADD COLUMN related_type text;
  END IF;
  
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'notifications' AND column_name = 'related_id'
  ) THEN
    ALTER TABLE public.notifications ADD COLUMN related_id uuid;
  END IF;
END $$;