-- Allow business admins to update their own business record (for theming, logo, etc.)
CREATE POLICY "Admins can update own business"
ON public.businesses
FOR UPDATE
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND id = get_user_business_id(auth.uid())
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND id = get_user_business_id(auth.uid())
);