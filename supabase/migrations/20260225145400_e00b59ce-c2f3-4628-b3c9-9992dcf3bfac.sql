
-- Explicit deny-all policy for password_reset_codes (service-role only table)
CREATE POLICY "Deny all client access to password reset codes"
ON public.password_reset_codes
FOR ALL
USING (false)
WITH CHECK (false);

COMMENT ON TABLE public.password_reset_codes IS 'Service role access only. Contains sensitive OTP codes for password reset. Client queries should never access this table directly.';
