-- Re-run with safe realtime publication changes (previous run failed due to duplicate_object)

-- =============================
-- 1) DATA CONSISTENCY: auto-set business_id on inserts
-- =============================

CREATE OR REPLACE FUNCTION public.set_business_id_from_auth()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.business_id IS NULL THEN
    NEW.business_id := public.get_user_business_id(auth.uid());
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_business_id_attendance') THEN
    CREATE TRIGGER set_business_id_attendance
    BEFORE INSERT ON public.attendance
    FOR EACH ROW
    EXECUTE FUNCTION public.set_business_id_from_auth();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_business_id_tasks') THEN
    CREATE TRIGGER set_business_id_tasks
    BEFORE INSERT ON public.tasks
    FOR EACH ROW
    EXECUTE FUNCTION public.set_business_id_from_auth();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_business_id_leave_requests') THEN
    CREATE TRIGGER set_business_id_leave_requests
    BEFORE INSERT ON public.leave_requests
    FOR EACH ROW
    EXECUTE FUNCTION public.set_business_id_from_auth();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_business_id_notifications') THEN
    CREATE TRIGGER set_business_id_notifications
    BEFORE INSERT ON public.notifications
    FOR EACH ROW
    EXECUTE FUNCTION public.set_business_id_from_auth();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_business_id_notification_templates') THEN
    CREATE TRIGGER set_business_id_notification_templates
    BEFORE INSERT ON public.notification_templates
    FOR EACH ROW
    EXECUTE FUNCTION public.set_business_id_from_auth();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_business_id_attendance_schedule') THEN
    CREATE TRIGGER set_business_id_attendance_schedule
    BEFORE INSERT ON public.attendance_schedule
    FOR EACH ROW
    EXECUTE FUNCTION public.set_business_id_from_auth();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_business_id_gps_logs') THEN
    CREATE TRIGGER set_business_id_gps_logs
    BEFORE INSERT ON public.gps_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.set_business_id_from_auth();
  END IF;
END;
$$;

-- =============================
-- 2) GPS LOGS: link to attendance + event type
-- =============================

ALTER TABLE public.gps_logs
  ADD COLUMN IF NOT EXISTS attendance_id UUID REFERENCES public.attendance(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS event_type TEXT;

-- =============================
-- 3) GENERAL ADMIN PRIVACY: restrict profile visibility
-- =============================

DROP POLICY IF EXISTS "Users can view profiles in own business" ON public.profiles;

CREATE POLICY "Business members can view profiles in own business"
ON public.profiles
FOR SELECT
USING (
  business_id = public.get_user_business_id(auth.uid())
  OR id = auth.uid()
);

CREATE POLICY "General admins can view business admin profiles"
ON public.profiles
FOR SELECT
USING (
  public.is_general_admin(auth.uid())
  AND public.has_role(id, 'admin'::public.app_role)
);

-- =============================
-- 4) PLATFORM COUNTS: RPC for GA dashboards (counts only)
-- =============================

CREATE OR REPLACE FUNCTION public.platform_business_user_counts()
RETURNS TABLE (business_id UUID, user_count BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.id AS business_id, COUNT(p.id) AS user_count
  FROM public.businesses b
  LEFT JOIN public.profiles p ON p.business_id = b.id
  GROUP BY b.id;
$$;

-- =============================
-- 5) CHAT V2: group support + strict isolation + safer RLS
-- =============================

ALTER TABLE public.chat_conversations
  ADD COLUMN IF NOT EXISTS conversation_type TEXT NOT NULL DEFAULT 'business',
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS created_by UUID,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS public.chat_members (
  conversation_id UUID NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);
ALTER TABLE public.chat_members ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.chat_messages
  DROP COLUMN IF EXISTS is_read;

CREATE OR REPLACE FUNCTION public.validate_chat_conversation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.conversation_type NOT IN ('business','platform') THEN
    RAISE EXCEPTION 'Invalid conversation_type';
  END IF;

  IF NEW.conversation_type = 'business' AND NEW.business_id IS NULL THEN
    RAISE EXCEPTION 'business_id is required for business conversations';
  END IF;

  IF NEW.conversation_type = 'platform' AND NEW.business_id IS NOT NULL THEN
    RAISE EXCEPTION 'business_id must be NULL for platform conversations';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'validate_chat_conversation_trigger') THEN
    CREATE TRIGGER validate_chat_conversation_trigger
    BEFORE INSERT OR UPDATE ON public.chat_conversations
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_chat_conversation();
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.can_access_chat_conversation(_conversation_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.chat_conversations c
    JOIN public.chat_members m ON m.conversation_id = c.id
    WHERE c.id = _conversation_id
      AND m.user_id = _user_id
      AND (
        (
          c.conversation_type = 'business'
          AND public.get_user_business_id(_user_id) = c.business_id
          AND NOT public.is_general_admin(_user_id)
        )
        OR
        (
          c.conversation_type = 'platform'
          AND c.business_id IS NULL
          AND (public.is_general_admin(_user_id) OR public.has_role(_user_id, 'admin'::public.app_role))
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.validate_chat_member_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c RECORD;
BEGIN
  SELECT * INTO c FROM public.chat_conversations WHERE id = NEW.conversation_id;
  IF c.id IS NULL THEN
    RAISE EXCEPTION 'Conversation not found';
  END IF;

  IF auth.uid() IS NULL OR c.created_by IS NULL OR auth.uid() <> c.created_by THEN
    RAISE EXCEPTION 'Only the conversation creator can add members';
  END IF;

  IF c.conversation_type = 'business' THEN
    IF public.is_general_admin(NEW.user_id) THEN
      RAISE EXCEPTION 'general_admin cannot join business chats';
    END IF;

    IF public.get_user_business_id(NEW.user_id) IS DISTINCT FROM c.business_id THEN
      RAISE EXCEPTION 'Member must belong to the same business';
    END IF;

    IF NOT (public.has_role(NEW.user_id, 'admin'::public.app_role) OR public.has_role(NEW.user_id, 'employee'::public.app_role)) THEN
      RAISE EXCEPTION 'Invalid role for business chat member';
    END IF;

  ELSE
    IF NOT public.is_general_admin(c.created_by) THEN
      RAISE EXCEPTION 'Only general_admin can create platform conversations';
    END IF;

    IF public.has_role(NEW.user_id, 'employee'::public.app_role) THEN
      RAISE EXCEPTION 'Employees cannot join platform conversations';
    END IF;

    IF NOT (public.is_general_admin(NEW.user_id) OR public.has_role(NEW.user_id, 'admin'::public.app_role)) THEN
      RAISE EXCEPTION 'Invalid role for platform chat member';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'validate_chat_member_insert_trigger') THEN
    CREATE TRIGGER validate_chat_member_insert_trigger
    BEFORE INSERT ON public.chat_members
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_chat_member_insert();
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.touch_chat_conversation_last_message_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.chat_conversations
  SET last_message_at = NEW.created_at, updated_at = now()
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'touch_chat_conversation_last_message_at_trigger') THEN
    CREATE TRIGGER touch_chat_conversation_last_message_at_trigger
    AFTER INSERT ON public.chat_messages
    FOR EACH ROW
    EXECUTE FUNCTION public.touch_chat_conversation_last_message_at();
  END IF;
END;
$$;

DROP POLICY IF EXISTS "Users can view own conversations" ON public.chat_conversations;
DROP POLICY IF EXISTS "Admins can create conversations" ON public.chat_conversations;
DROP POLICY IF EXISTS "Users can update own conversations" ON public.chat_conversations;
DROP POLICY IF EXISTS "Users can view messages in own conversations" ON public.chat_messages;
DROP POLICY IF EXISTS "Users can send messages in own conversations" ON public.chat_messages;
DROP POLICY IF EXISTS "Users can mark messages as read" ON public.chat_messages;

CREATE POLICY "Chat: members can view conversations"
ON public.chat_conversations
FOR SELECT
USING (public.can_access_chat_conversation(id, auth.uid()));

CREATE POLICY "Chat: members can update conversations"
ON public.chat_conversations
FOR UPDATE
USING (public.can_access_chat_conversation(id, auth.uid()))
WITH CHECK (public.can_access_chat_conversation(id, auth.uid()));

CREATE POLICY "Chat: create business conversations"
ON public.chat_conversations
FOR INSERT
WITH CHECK (
  created_by = auth.uid()
  AND conversation_type = 'business'
  AND business_id = public.get_user_business_id(auth.uid())
  AND NOT public.is_general_admin(auth.uid())
);

CREATE POLICY "Chat: create platform conversations"
ON public.chat_conversations
FOR INSERT
WITH CHECK (
  created_by = auth.uid()
  AND conversation_type = 'platform'
  AND business_id IS NULL
  AND public.is_general_admin(auth.uid())
);

CREATE POLICY "Chat: members can view members"
ON public.chat_members
FOR SELECT
USING (public.can_access_chat_conversation(conversation_id, auth.uid()));

CREATE POLICY "Chat: creator can add members"
ON public.chat_members
FOR INSERT
WITH CHECK (
  auth.uid() = (SELECT created_by FROM public.chat_conversations c WHERE c.id = conversation_id)
);

CREATE POLICY "Chat: users can update last_read_at"
ON public.chat_members
FOR UPDATE
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Chat: members can view messages"
ON public.chat_messages
FOR SELECT
USING (public.can_access_chat_conversation(conversation_id, auth.uid()));

CREATE POLICY "Chat: members can send messages"
ON public.chat_messages
FOR INSERT
WITH CHECK (
  sender_id = auth.uid()
  AND public.can_access_chat_conversation(conversation_id, auth.uid())
);

CREATE OR REPLACE FUNCTION public.list_business_admin_profiles()
RETURNS TABLE(id uuid, full_name text, avatar_url text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.full_name, p.avatar_url
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id
  WHERE ur.role = 'admin'
    AND p.business_id = public.get_user_business_id(auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.list_business_employee_profiles()
RETURNS TABLE(id uuid, full_name text, avatar_url text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.full_name, p.avatar_url
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id
  WHERE ur.role = 'employee'
    AND p.business_id = public.get_user_business_id(auth.uid())
    AND public.has_role(auth.uid(), 'admin'::public.app_role);
$$;

CREATE OR REPLACE FUNCTION public.list_platform_business_admin_profiles()
RETURNS TABLE(id uuid, full_name text, avatar_url text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.full_name, p.avatar_url
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id
  WHERE ur.role = 'admin'
    AND public.is_general_admin(auth.uid());
$$;

-- Safe realtime publication additions
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_members;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_conversations;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;
END;
$$;
