import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

interface SubscriptionState {
  subscribed: boolean;
  status: string | null;
  productId: string | null;
  planName: string | null;
  subscriptionEnd: string | null;
  employeeLimit: number | null;
  paymentSource: string | null;
  isLifetime: boolean;
  loading: boolean;
}

export function useSubscription() {
  const { user, role } = useAuth();
  const [state, setState] = useState<SubscriptionState>({
    subscribed: false,
    status: null,
    productId: null,
    planName: null,
    subscriptionEnd: null,
    employeeLimit: null,
    paymentSource: null,
    isLifetime: false,
    loading: true,
  });

  const checkSubscription = useCallback(async () => {
    if (!user || role !== "admin") {
      setState((s) => ({ ...s, loading: false }));
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("check-subscription");
      if (error) throw error;
      setState({
        subscribed: data?.subscribed ?? false,
        status: data?.status ?? null,
        productId: data?.product_id ?? null,
        planName: data?.plan_name ?? null,
        subscriptionEnd: data?.subscription_end ?? null,
        employeeLimit: data?.employee_limit ?? null,
        paymentSource: data?.payment_source ?? null,
        isLifetime: data?.is_lifetime ?? false,
        loading: false,
      });
    } catch (err) {
      console.error("Error checking subscription:", err);
      setState((s) => ({ ...s, loading: false }));
    }
  }, [user, role]);

  useEffect(() => {
    checkSubscription();
    const interval = setInterval(checkSubscription, 120_000);
    return () => clearInterval(interval);
  }, [checkSubscription]);

  return { ...state, refresh: checkSubscription };
}
