-- Chat conversations table
CREATE TABLE public.chat_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES businesses(id),
  participant_1 UUID NOT NULL,
  participant_2 UUID NOT NULL,
  last_message_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(participant_1, participant_2)
);

ALTER TABLE public.chat_conversations ENABLE ROW LEVEL SECURITY;

-- Chat messages table
CREATE TABLE public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- RLS: Users can view conversations they're part of
CREATE POLICY "Users can view own conversations"
ON public.chat_conversations FOR SELECT
USING (
  auth.uid() = participant_1 OR auth.uid() = participant_2
);

-- RLS: Users can create conversations (admin or general_admin)
CREATE POLICY "Admins can create conversations"
ON public.chat_conversations FOR INSERT
WITH CHECK (
  auth.uid() = participant_1 OR auth.uid() = participant_2
);

-- RLS: Users can update conversations they're part of
CREATE POLICY "Users can update own conversations"
ON public.chat_conversations FOR UPDATE
USING (
  auth.uid() = participant_1 OR auth.uid() = participant_2
);

-- RLS: Users can view messages in their conversations
CREATE POLICY "Users can view messages in own conversations"
ON public.chat_messages FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM chat_conversations c
    WHERE c.id = conversation_id
    AND (c.participant_1 = auth.uid() OR c.participant_2 = auth.uid())
  )
);

-- RLS: Users can send messages in their conversations
CREATE POLICY "Users can send messages in own conversations"
ON public.chat_messages FOR INSERT
WITH CHECK (
  sender_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM chat_conversations c
    WHERE c.id = conversation_id
    AND (c.participant_1 = auth.uid() OR c.participant_2 = auth.uid())
  )
);

-- RLS: Users can update (mark read) messages sent TO them
CREATE POLICY "Users can mark messages as read"
ON public.chat_messages FOR UPDATE
USING (
  sender_id != auth.uid()
  AND EXISTS (
    SELECT 1 FROM chat_conversations c
    WHERE c.id = conversation_id
    AND (c.participant_1 = auth.uid() OR c.participant_2 = auth.uid())
  )
);

-- Enable realtime for chat messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_conversations;