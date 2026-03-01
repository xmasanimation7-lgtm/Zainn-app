
-- Table to store password reset OTP codes
CREATE TABLE public.password_reset_codes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  used BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- No RLS needed - this table is only accessed by the edge function via service role
ALTER TABLE public.password_reset_codes ENABLE ROW LEVEL SECURITY;

-- Index for fast lookup
CREATE INDEX idx_password_reset_codes_email ON public.password_reset_codes (email, used, expires_at);

-- Auto-cleanup old codes (older than 1 hour)
CREATE OR REPLACE FUNCTION public.cleanup_expired_reset_codes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  DELETE FROM public.password_reset_codes
  WHERE expires_at < now() - interval '1 hour';
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_cleanup_reset_codes
AFTER INSERT ON public.password_reset_codes
FOR EACH STATEMENT
EXECUTE FUNCTION public.cleanup_expired_reset_codes();
