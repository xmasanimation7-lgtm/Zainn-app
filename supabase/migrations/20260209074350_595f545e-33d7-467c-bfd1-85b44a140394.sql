
-- Phase 1 Step 2: Multi-tenancy Foundation

-- 1. Create businesses table
CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  logo_url TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT false,
  is_suspended BOOLEAN NOT NULL DEFAULT false,
  theme_config JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;

-- 2. Create a default business for existing data
INSERT INTO public.businesses (id, name, is_active, contact_email)
VALUES ('00000000-0000-0000-0000-000000000001', 'Default Business', true, 'admin@zainn.app')
ON CONFLICT (id) DO NOTHING;

-- 3. Add business_id to all data tables
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.businesses(id);
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.businesses(id);
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.businesses(id);
ALTER TABLE public.gps_logs ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.businesses(id);
ALTER TABLE public.leave_requests ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.businesses(id);
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.businesses(id);
ALTER TABLE public.notification_templates ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.businesses(id);
ALTER TABLE public.attendance_schedule ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.businesses(id);

-- 4. Backfill existing data with default business
UPDATE public.profiles SET business_id = '00000000-0000-0000-0000-000000000001' WHERE business_id IS NULL;
UPDATE public.tasks SET business_id = '00000000-0000-0000-0000-000000000001' WHERE business_id IS NULL;
UPDATE public.attendance SET business_id = '00000000-0000-0000-0000-000000000001' WHERE business_id IS NULL;
UPDATE public.gps_logs SET business_id = '00000000-0000-0000-0000-000000000001' WHERE business_id IS NULL;
UPDATE public.leave_requests SET business_id = '00000000-0000-0000-0000-000000000001' WHERE business_id IS NULL;
UPDATE public.notifications SET business_id = '00000000-0000-0000-0000-000000000001' WHERE business_id IS NULL;
UPDATE public.notification_templates SET business_id = '00000000-0000-0000-0000-000000000001' WHERE business_id IS NULL;
UPDATE public.attendance_schedule SET business_id = '00000000-0000-0000-0000-000000000001' WHERE business_id IS NULL;

-- 5. Helper functions
CREATE OR REPLACE FUNCTION public.get_user_business_id(_user_id UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT business_id FROM public.profiles WHERE id = _user_id LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.is_general_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'general_admin'
  )
$$;

-- 6. RLS for businesses table
CREATE POLICY "General admins can view all businesses"
  ON public.businesses FOR SELECT
  USING (is_general_admin(auth.uid()));

CREATE POLICY "General admins can manage businesses"
  ON public.businesses FOR ALL
  USING (is_general_admin(auth.uid()));

CREATE POLICY "Business members can view own business"
  ON public.businesses FOR SELECT
  USING (id = get_user_business_id(auth.uid()));

CREATE POLICY "Anyone can insert business during registration"
  ON public.businesses FOR INSERT
  WITH CHECK (true);

-- 7. Drop old RLS policies and recreate with business isolation

-- profiles
DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can insert profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admins can delete profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view profiles in own business" ON public.profiles;
DROP POLICY IF EXISTS "Admins can insert profiles in own business" ON public.profiles;
DROP POLICY IF EXISTS "Admins can delete profiles in own business" ON public.profiles;

CREATE POLICY "Users can view profiles in own business"
  ON public.profiles FOR SELECT
  USING (
    business_id = get_user_business_id(auth.uid())
    OR is_general_admin(auth.uid())
    OR id = auth.uid()
  );

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid());

CREATE POLICY "Admins can insert profiles in own business"
  ON public.profiles FOR INSERT
  WITH CHECK (
    (has_role(auth.uid(), 'admin') AND business_id = get_user_business_id(auth.uid()))
    OR is_general_admin(auth.uid())
  );

CREATE POLICY "Admins can delete profiles in own business"
  ON public.profiles FOR DELETE
  USING (
    (has_role(auth.uid(), 'admin') AND business_id = get_user_business_id(auth.uid()))
    OR is_general_admin(auth.uid())
  );

-- tasks
DROP POLICY IF EXISTS "Admins can manage tasks" ON public.tasks;
DROP POLICY IF EXISTS "Users can view assigned tasks" ON public.tasks;
DROP POLICY IF EXISTS "Users can update own tasks" ON public.tasks;
DROP POLICY IF EXISTS "Admins can manage tasks in own business" ON public.tasks;
DROP POLICY IF EXISTS "Users can view assigned tasks in own business" ON public.tasks;
DROP POLICY IF EXISTS "Users can update own tasks in own business" ON public.tasks;

CREATE POLICY "Admins can manage tasks in own business"
  ON public.tasks FOR ALL
  USING (has_role(auth.uid(), 'admin') AND business_id = get_user_business_id(auth.uid()));

CREATE POLICY "Users can view assigned tasks in own business"
  ON public.tasks FOR SELECT
  USING (assigned_to = auth.uid() AND business_id = get_user_business_id(auth.uid()));

CREATE POLICY "Users can update own tasks in own business"
  ON public.tasks FOR UPDATE
  USING (assigned_to = auth.uid() AND business_id = get_user_business_id(auth.uid()));

-- attendance
DROP POLICY IF EXISTS "Admins can manage attendance" ON public.attendance;
DROP POLICY IF EXISTS "Users can view own attendance" ON public.attendance;
DROP POLICY IF EXISTS "Users can insert own attendance" ON public.attendance;
DROP POLICY IF EXISTS "Admins can manage attendance in own business" ON public.attendance;

CREATE POLICY "Admins can manage attendance in own business"
  ON public.attendance FOR ALL
  USING (has_role(auth.uid(), 'admin') AND business_id = get_user_business_id(auth.uid()));

CREATE POLICY "Users can view own attendance"
  ON public.attendance FOR SELECT
  USING (user_id = auth.uid() AND business_id = get_user_business_id(auth.uid()));

CREATE POLICY "Users can insert own attendance"
  ON public.attendance FOR INSERT
  WITH CHECK (user_id = auth.uid() AND business_id = get_user_business_id(auth.uid()));

-- gps_logs
DROP POLICY IF EXISTS "Users can insert own gps logs" ON public.gps_logs;
DROP POLICY IF EXISTS "Users can view own gps logs" ON public.gps_logs;

CREATE POLICY "Users can insert own gps logs"
  ON public.gps_logs FOR INSERT
  WITH CHECK (user_id = auth.uid() AND business_id = get_user_business_id(auth.uid()));

CREATE POLICY "Users can view own gps logs"
  ON public.gps_logs FOR SELECT
  USING (
    (user_id = auth.uid() OR has_role(auth.uid(), 'admin'))
    AND business_id = get_user_business_id(auth.uid())
  );

-- leave_requests
DROP POLICY IF EXISTS "Admins can manage leave requests" ON public.leave_requests;
DROP POLICY IF EXISTS "Users can view own leave requests" ON public.leave_requests;
DROP POLICY IF EXISTS "Users can insert own leave requests" ON public.leave_requests;
DROP POLICY IF EXISTS "Users can update own pending leave requests" ON public.leave_requests;
DROP POLICY IF EXISTS "Admins can manage leave requests in own business" ON public.leave_requests;

CREATE POLICY "Admins can manage leave requests in own business"
  ON public.leave_requests FOR ALL
  USING (has_role(auth.uid(), 'admin') AND business_id = get_user_business_id(auth.uid()));

CREATE POLICY "Users can view own leave requests"
  ON public.leave_requests FOR SELECT
  USING (user_id = auth.uid() AND business_id = get_user_business_id(auth.uid()));

CREATE POLICY "Users can insert own leave requests"
  ON public.leave_requests FOR INSERT
  WITH CHECK (user_id = auth.uid() AND business_id = get_user_business_id(auth.uid()));

CREATE POLICY "Users can update own pending leave requests"
  ON public.leave_requests FOR UPDATE
  USING (user_id = auth.uid() AND status = 'pending' AND business_id = get_user_business_id(auth.uid()));

-- notifications
DROP POLICY IF EXISTS "Admins can manage notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can view own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Admins can manage notifications in own business" ON public.notifications;

CREATE POLICY "Admins can manage notifications in own business"
  ON public.notifications FOR ALL
  USING (has_role(auth.uid(), 'admin') AND business_id = get_user_business_id(auth.uid()));

CREATE POLICY "Users can view own notifications"
  ON public.notifications FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  USING (user_id = auth.uid());

-- notification_templates
DROP POLICY IF EXISTS "Admins can manage notification templates" ON public.notification_templates;
DROP POLICY IF EXISTS "Admins can manage notification templates in own business" ON public.notification_templates;

CREATE POLICY "Admins can manage notification templates in own business"
  ON public.notification_templates FOR ALL
  USING (has_role(auth.uid(), 'admin') AND business_id = get_user_business_id(auth.uid()));

-- attendance_schedule
DROP POLICY IF EXISTS "Admins can manage attendance schedule" ON public.attendance_schedule;
DROP POLICY IF EXISTS "Everyone can view attendance schedule" ON public.attendance_schedule;
DROP POLICY IF EXISTS "Admins can manage attendance schedule in own business" ON public.attendance_schedule;
DROP POLICY IF EXISTS "Users can view attendance schedule in own business" ON public.attendance_schedule;

CREATE POLICY "Admins can manage attendance schedule in own business"
  ON public.attendance_schedule FOR ALL
  USING (has_role(auth.uid(), 'admin') AND business_id = get_user_business_id(auth.uid()));

CREATE POLICY "Users can view attendance schedule in own business"
  ON public.attendance_schedule FOR SELECT
  USING (business_id = get_user_business_id(auth.uid()));

-- 8. Update handle_new_user to include business_id
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _business_id UUID;
BEGIN
  _business_id := (NEW.raw_user_meta_data->>'business_id')::UUID;

  INSERT INTO public.profiles (id, full_name, business_id)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    _business_id
  );
  
  INSERT INTO public.user_roles (user_id, role)
  VALUES (
    NEW.id,
    COALESCE((NEW.raw_user_meta_data->>'role')::app_role, 'employee')
  );
  
  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id);
  
  RETURN NEW;
END;
$$;

-- 9. Indexes for performance
CREATE INDEX IF NOT EXISTS idx_profiles_business_id ON public.profiles(business_id);
CREATE INDEX IF NOT EXISTS idx_tasks_business_id ON public.tasks(business_id);
CREATE INDEX IF NOT EXISTS idx_attendance_business_id ON public.attendance(business_id);
CREATE INDEX IF NOT EXISTS idx_gps_logs_business_id ON public.gps_logs(business_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_business_id ON public.leave_requests(business_id);
CREATE INDEX IF NOT EXISTS idx_notifications_business_id ON public.notifications(business_id);

-- 10. Trigger for businesses updated_at
CREATE TRIGGER update_businesses_updated_at
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
