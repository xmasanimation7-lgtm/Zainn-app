
-- Fix: Remove overly permissive INSERT policy on businesses
-- Business creation will be handled via edge function with service role key
DROP POLICY IF EXISTS "Anyone can insert business during registration" ON public.businesses;
