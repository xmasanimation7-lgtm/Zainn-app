-- Allow general admins to insert notifications (platform-level, no business_id)
CREATE POLICY "General admins can insert notifications"
ON public.notifications
FOR INSERT
WITH CHECK (
  is_general_admin(auth.uid()) AND business_id IS NULL
);

-- Allow general admins to view notifications they sent (platform-level)
CREATE POLICY "General admins can view platform notifications"
ON public.notifications
FOR SELECT
USING (
  is_general_admin(auth.uid()) AND business_id IS NULL
);