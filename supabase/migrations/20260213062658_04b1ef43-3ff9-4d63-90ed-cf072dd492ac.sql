
-- Fix SELECT policy: also allow conversation creator to see it
DROP POLICY IF EXISTS "Chat: members can view conversations" ON public.chat_conversations;
CREATE POLICY "Chat: members can view conversations"
ON public.chat_conversations
FOR SELECT
TO authenticated
USING (can_access_chat_conversation(id, auth.uid()) OR created_by = auth.uid());

-- Fix UPDATE policy similarly
DROP POLICY IF EXISTS "Chat: members can update conversations" ON public.chat_conversations;
CREATE POLICY "Chat: members can update conversations"
ON public.chat_conversations
FOR UPDATE
TO authenticated
USING (can_access_chat_conversation(id, auth.uid()) OR created_by = auth.uid())
WITH CHECK (can_access_chat_conversation(id, auth.uid()) OR created_by = auth.uid());
