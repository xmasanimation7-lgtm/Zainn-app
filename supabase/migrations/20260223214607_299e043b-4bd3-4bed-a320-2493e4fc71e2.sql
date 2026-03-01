
-- Subscription status enum
CREATE TYPE public.subscription_status AS ENUM (
  'active',
  'active_manual',
  'expired',
  'paused',
  'blocked',
  'lifetime'
);

-- Subscriptions table — one row per business
CREATE TABLE public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL UNIQUE REFERENCES public.businesses(id) ON DELETE CASCADE,
  plan_product_id TEXT, -- Stripe product ID or plan identifier
  plan_name TEXT, -- human-readable: Solo, Crew, Team, etc.
  employee_limit INT, -- null = unlimited (Enterprise)
  status public.subscription_status NOT NULL DEFAULT 'expired',
  payment_source TEXT NOT NULL DEFAULT 'stripe' CHECK (payment_source IN ('stripe', 'manual')),
  stripe_subscription_id TEXT, -- Stripe sub id if applicable
  start_date TIMESTAMPTZ DEFAULT now(),
  expiration_date TIMESTAMPTZ, -- null for lifetime
  is_lifetime BOOLEAN NOT NULL DEFAULT false,
  assigned_by UUID, -- general_admin user id who assigned manually
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- General admins can do everything
CREATE POLICY "General admins can manage subscriptions"
ON public.subscriptions FOR ALL
USING (public.is_general_admin(auth.uid()));

-- Admins can view their own business subscription
CREATE POLICY "Admins can view own subscription"
ON public.subscriptions FOR SELECT
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  AND business_id = public.get_user_business_id(auth.uid())
);

-- Trigger for updated_at
CREATE TRIGGER update_subscriptions_updated_at
BEFORE UPDATE ON public.subscriptions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Index for lookups
CREATE INDEX idx_subscriptions_business_id ON public.subscriptions(business_id);
CREATE INDEX idx_subscriptions_status ON public.subscriptions(status);
