
-- Fix: Change INSERT policies from RESTRICTIVE to PERMISSIVE
DROP POLICY "Chat: create business conversations" ON public.chat_conversations;
DROP POLICY "Chat: create platform conversations" ON public.chat_conversations;

CREATE POLICY "Chat: create business conversations"
ON public.chat_conversations
FOR INSERT
TO authenticated
WITH CHECK (
  (created_by = auth.uid())
  AND (conversation_type = 'business')
  AND (business_id = get_user_business_id(auth.uid()))
  AND (NOT is_general_admin(auth.uid()))
);

CREATE POLICY "Chat: create platform conversations"
ON public.chat_conversations
FOR INSERT
TO authenticated
WITH CHECK (
  (created_by = auth.uid())
  AND (conversation_type = 'platform')
  AND (business_id IS NULL)
  AND is_general_admin(auth.uid())
);
