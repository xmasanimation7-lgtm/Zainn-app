
-- Fix: "Admins can manage roles" RLS policy is too broad — any admin can modify any user's role.
-- Scope it so admins can only manage roles for users in their own business.

DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;

CREATE POLICY "Admins can manage roles in own business"
ON public.user_roles
FOR ALL
USING (
  (
    has_role(auth.uid(), 'admin'::app_role)
    AND get_user_business_id(auth.uid()) = get_user_business_id(user_id)
  )
  OR is_general_admin(auth.uid())
);
