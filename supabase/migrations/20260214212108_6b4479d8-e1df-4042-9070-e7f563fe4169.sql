-- Add reply_to_id to chat_messages
ALTER TABLE public.chat_messages ADD COLUMN reply_to_id uuid REFERENCES public.chat_messages(id) DEFAULT NULL;

-- Add avatar_url to chat_conversations for group profile images
ALTER TABLE public.chat_conversations ADD COLUMN avatar_url text DEFAULT NULL;

-- Create reactions table
CREATE TABLE public.chat_reactions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  message_id uuid NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  emoji text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(message_id, user_id, emoji)
);

-- Enable RLS on chat_reactions
ALTER TABLE public.chat_reactions ENABLE ROW LEVEL SECURITY;

-- Reactions policies: members of the conversation can view and manage their own reactions
CREATE POLICY "Users can view reactions in their conversations"
  ON public.chat_reactions FOR SELECT
  USING (
    can_access_chat_conversation(
      (SELECT conversation_id FROM public.chat_messages WHERE id = message_id),
      auth.uid()
    )
  );

CREATE POLICY "Users can add reactions"
  ON public.chat_reactions FOR INSERT
  WITH CHECK (
    user_id = auth.uid() AND
    can_access_chat_conversation(
      (SELECT conversation_id FROM public.chat_messages WHERE id = message_id),
      auth.uid()
    )
  );

CREATE POLICY "Users can remove own reactions"
  ON public.chat_reactions FOR DELETE
  USING (user_id = auth.uid());

-- Add realtime for reactions
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_reactions;