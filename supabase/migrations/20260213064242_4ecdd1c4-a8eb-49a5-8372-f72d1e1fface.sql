
-- Add attachment support to chat_messages
ALTER TABLE public.chat_messages
ADD COLUMN attachment_url text DEFAULT NULL,
ADD COLUMN attachment_type text DEFAULT NULL;

-- attachment_type can be: 'file', 'image', 'voice'
