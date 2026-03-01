import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[CHECK-SUBSCRIPTION] ${step}${detailsStr}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    { global: { headers: { Authorization: authHeader ?? "" } } }
  );

  const adminClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  try {
    logStep("Function started");

    if (!authHeader) throw new Error("No authorization header provided");

    const { data: userData, error: userError } = await supabaseClient.auth.getUser();
    if (userError) throw new Error(`Authentication error: ${userError.message}`);
    const user = userData.user;
    if (!user?.email) throw new Error("User not authenticated");
    logStep("User authenticated", { userId: user.id, email: user.email });

    // Get the business_id for this admin
    const { data: profile } = await adminClient
      .from("profiles")
      .select("business_id")
      .eq("id", user.id)
      .single();

    const businessId = profile?.business_id;
    logStep("Business ID", { businessId });

    if (!businessId) {
      return new Response(JSON.stringify({ subscribed: false, status: "expired", product_id: null, subscription_end: null, employee_limit: null, plan_name: null, payment_source: null, is_lifetime: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    // ─── CHECK LOCAL SUBSCRIPTIONS TABLE FIRST (manual overrides Stripe) ───
    const { data: localSub } = await adminClient
      .from("subscriptions")
      .select("*")
      .eq("business_id", businessId)
      .maybeSingle();

    if (localSub) {
      logStep("Found local subscription record", { status: localSub.status, payment_source: localSub.payment_source });

      // Priority: blocked > paused > expired > lifetime > active_manual > active
      const status = localSub.status as string;

      // Check if expired based on expiration_date (unless lifetime)
      let effectiveStatus = status;
      if (!localSub.is_lifetime && localSub.expiration_date && (status === "active" || status === "active_manual")) {
        const now = new Date();
        const expiry = new Date(localSub.expiration_date);
        if (expiry < now) {
          effectiveStatus = "expired";
          // Update the record
          await adminClient.from("subscriptions").update({ status: "expired" }).eq("id", localSub.id);
        }
      }

      const isActive = effectiveStatus === "active" || effectiveStatus === "active_manual" || effectiveStatus === "lifetime";

      // Sync business is_active
      await adminClient.from("businesses").update({ is_active: isActive }).eq("id", businessId);

      return new Response(JSON.stringify({
        subscribed: isActive,
        status: effectiveStatus,
        product_id: localSub.plan_product_id,
        plan_name: localSub.plan_name,
        subscription_end: localSub.expiration_date,
        employee_limit: localSub.employee_limit,
        payment_source: localSub.payment_source,
        is_lifetime: localSub.is_lifetime,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    // ─── NO LOCAL RECORD — FALL BACK TO STRIPE ───
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) {
      logStep("No STRIPE_SECRET_KEY, no local sub — returning unsubscribed");
      await adminClient.from("businesses").update({ is_active: false }).eq("id", businessId);
      return new Response(JSON.stringify({ subscribed: false, status: "expired", product_id: null, subscription_end: null, employee_limit: null, plan_name: null, payment_source: null, is_lifetime: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });

    if (customers.data.length === 0) {
      logStep("No Stripe customer found");
      await adminClient.from("businesses").update({ is_active: false }).eq("id", businessId);
      return new Response(JSON.stringify({ subscribed: false, status: "expired", product_id: null, subscription_end: null, employee_limit: null, plan_name: null, payment_source: "stripe", is_lifetime: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const customerId = customers.data[0].id;
    logStep("Found Stripe customer", { customerId });

    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      status: "active",
      limit: 1,
    });

    const hasActiveSub = subscriptions.data.length > 0;
    let productId: string | null = null;
    let subscriptionEnd: string | null = null;
    let employeeLimit: number | null = null;
    let planName: string | null = null;
    let stripeSubId: string | null = null;

    // Plan limits mapping
    const PLAN_LIMITS: Record<string, { limit: number | null; name: string }> = {
      "prod_TzDSt86YHnTO4P": { limit: 1, name: "Zainn Solo" },
      "prod_TzDTOaTMsJ8WVJ": { limit: 5, name: "Zainn Crew" },
      "prod_TzDTSIHFONWSyB": { limit: 20, name: "Zainn Team" },
      "prod_zainn_operator": { limit: 50, name: "Zainn Operator" },
      "prod_zainn_enterprise": { limit: null, name: "Zainn Enterprise" },
    };

    if (hasActiveSub) {
      const subscription = subscriptions.data[0];
      subscriptionEnd = new Date(subscription.current_period_end * 1000).toISOString();
      productId = subscription.items.data[0].price.product as string;
      stripeSubId = subscription.id;
      const planInfo = PLAN_LIMITS[productId];
      employeeLimit = planInfo?.limit ?? null;
      planName = planInfo?.name ?? null;
      logStep("Active subscription found", { productId, subscriptionEnd });

      // Upsert into local subscriptions table for future lookups
      await adminClient.from("subscriptions").upsert({
        business_id: businessId,
        plan_product_id: productId,
        plan_name: planName,
        employee_limit: employeeLimit,
        status: "active",
        payment_source: "stripe",
        stripe_subscription_id: stripeSubId,
        start_date: new Date(subscription.current_period_start * 1000).toISOString(),
        expiration_date: subscriptionEnd,
        is_lifetime: false,
      }, { onConflict: "business_id" });
    }

    // Sync business is_active status
    await adminClient
      .from("businesses")
      .update({ is_active: hasActiveSub })
      .eq("id", businessId);
    logStep("Updated business is_active", { businessId, is_active: hasActiveSub });

    return new Response(JSON.stringify({
      subscribed: hasActiveSub,
      status: hasActiveSub ? "active" : "expired",
      product_id: productId,
      plan_name: planName,
      subscription_end: subscriptionEnd,
      employee_limit: employeeLimit,
      payment_source: "stripe",
      is_lifetime: false,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logStep("ERROR", { message: errorMessage });
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
