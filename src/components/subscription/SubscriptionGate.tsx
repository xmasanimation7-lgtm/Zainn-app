import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Check, Zap, Building2, Rocket, ExternalLink, CreditCard, Users, Crown, Mail } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Plan {
  name: string;
  price: number | null;
  priceId: string | null;
  productId: string;
  employeeLimit: number | null;
  description: string;
  features: string[];
  badge?: string;
  highlighted?: boolean;
  contactSales?: boolean;
}

const PLANS: Plan[] = [
  {
    name: "Zainn Solo",
    price: 29,
    priceId: "price_1T1F1fBbkIdFCTbEAbCUQTnC",
    productId: "prod_TzDSt86YHnTO4P",
    employeeLimit: 1,
    description: "For solo operators with 1 employee",
    features: [
      "1 employee",
      "Attendance tracking",
      "Task management",
      "Basic reports",
      "Chat messaging",
    ],
  },
  {
    name: "Zainn Crew",
    price: 79,
    priceId: "price_1T1F27BbkIdFCTbEzBc7FGel",
    productId: "prod_TzDTOaTMsJ8WVJ",
    employeeLimit: 5,
    description: "For small teams up to 5 employees",
    features: [
      "Up to 5 employees",
      "GPS attendance tracking",
      "Task management",
      "Leave management",
      "Chat messaging",
    ],
  },
  {
    name: "Zainn Team",
    price: 249,
    priceId: "price_1T1F2OBbkIdFCTbEqoXmsIIK",
    productId: "prod_TzDTSIHFONWSyB",
    employeeLimit: 20,
    description: "For growing businesses up to 20 employees",
    features: [
      "Up to 20 employees",
      "All Crew features",
      "Advanced reports",
      "Excel exports",
      "Priority support",
    ],
    badge: "Most Popular",
    highlighted: true,
  },
  {
    name: "Zainn Operator",
    price: 599,
    priceId: "price_zainn_operator",
    productId: "prod_zainn_operator",
    employeeLimit: 50,
    description: "For larger operations up to 50 employees",
    features: [
      "Up to 50 employees",
      "All Team features",
      "Custom branding",
      "Dedicated support",
      "SLA guarantee",
    ],
  },
  {
    name: "Zainn Enterprise",
    price: null,
    priceId: null,
    productId: "prod_zainn_enterprise",
    employeeLimit: null,
    description: "50+ employees — tailored for your needs",
    features: [
      "Unlimited employees",
      "All Operator features",
      "White-label option",
      "Dedicated account manager",
      "Custom integrations",
    ],
    contactSales: true,
  },
];

/** Maps product_id → employee limit for use across the app */
export const PLAN_LIMITS: Record<string, number | null> = {};
PLANS.forEach((p) => {
  PLAN_LIMITS[p.productId] = p.employeeLimit;
});

interface SubscriptionGateProps {
  onSubscribed: () => void;
}

export function SubscriptionGate({ onSubscribed }: SubscriptionGateProps) {
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const { toast } = useToast();

  const handleSelectPlan = async (plan: Plan) => {
    if (plan.contactSales) {
      // Use location.href to avoid popup blocker issues and prevent auto-trigger
      window.location.href = "mailto:sales@zainn.app?subject=Enterprise Plan Inquiry";
      return;
    }
    if (!plan.priceId) return;

    setLoadingPlan(plan.priceId);
    try {
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: { price_id: plan.priceId },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      if (data?.url) {
        window.open(data.url, "_blank");
        toast({
          title: "Checkout opened",
          description: "Complete your payment in the new tab, then click 'I've paid' below.",
        });
      }
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.message || "Failed to start checkout. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoadingPlan(null);
    }
  };

  const handleCheckStatus = async () => {
    setCheckingStatus(true);
    try {
      const { data, error } = await supabase.functions.invoke("check-subscription");
      if (error) throw error;
      if (data?.subscribed) {
        toast({
          title: "Subscription active!",
          description: "Your account has been unlocked. Welcome!",
        });
        onSubscribed();
      } else {
        toast({
          title: "Payment not found yet",
          description: "Please complete the payment and try again. It may take a moment to process.",
          variant: "destructive",
        });
      }
    } catch (err: any) {
      toast({
        title: "Error checking status",
        description: err.message || "Could not verify subscription.",
        variant: "destructive",
      });
    } finally {
      setCheckingStatus(false);
    }
  };

  const getPlanIcon = (name: string) => {
    if (name.includes("Solo")) return Zap;
    if (name.includes("Crew")) return Users;
    if (name.includes("Team")) return Rocket;
    if (name.includes("Operator")) return Building2;
    if (name.includes("Enterprise")) return Crown;
    return Zap;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 backdrop-blur-sm overflow-y-auto py-8">
      <div className="w-full max-w-6xl mx-auto px-4 space-y-8 animate-fade-in">
        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 mb-2">
            <CreditCard className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Choose Your Plan</h1>
          <p className="text-muted-foreground max-w-md mx-auto">
            Activate your Zainn subscription to unlock your admin dashboard and start managing your team.
          </p>
        </div>

        {/* Plans Grid */}
        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
          {PLANS.map((plan) => {
            const Icon = getPlanIcon(plan.name);
            return (
              <div
                key={plan.productId}
                className={`relative rounded-2xl border p-5 space-y-4 transition-all ${
                  plan.highlighted
                    ? "border-primary bg-primary/5 shadow-lg scale-[1.02]"
                    : "border-border bg-card"
                }`}
              >
                {plan.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-primary text-primary-foreground px-3 py-1">
                      {plan.badge}
                    </Badge>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Icon className="h-5 w-5 text-primary" />
                    <h3 className="text-base font-bold">{plan.name}</h3>
                  </div>
                  <p className="text-xs text-muted-foreground">{plan.description}</p>
                </div>

                <div className="flex items-baseline gap-1">
                  {plan.price !== null ? (
                    <>
                      <span className="text-3xl font-bold">${plan.price}</span>
                      <span className="text-muted-foreground text-sm">/mo</span>
                    </>
                  ) : (
                    <span className="text-lg font-bold text-primary">Contact Sales</span>
                  )}
                </div>

                <ul className="space-y-1.5">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-center gap-2 text-xs">
                      <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                      {feature}
                    </li>
                  ))}
                </ul>

                <Button
                  className={`w-full ${plan.highlighted ? "gradient-primary text-white" : ""}`}
                  variant={plan.highlighted ? "default" : "outline"}
                  size="sm"
                  disabled={!!loadingPlan}
                  onClick={() => handleSelectPlan(plan)}
                >
                  {loadingPlan === plan.priceId ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Opening...
                    </>
                  ) : plan.contactSales ? (
                    <>
                      <Mail className="mr-2 h-4 w-4" />
                      Contact Sales
                    </>
                  ) : (
                    <>
                      <ExternalLink className="mr-2 h-4 w-4" />
                      Get {plan.name.replace("Zainn ", "")}
                    </>
                  )}
                </Button>
              </div>
            );
          })}
        </div>

        {/* After payment CTA */}
        <div className="text-center space-y-3 pb-4">
          <p className="text-sm text-muted-foreground">
            Already completed your payment in the checkout window?
          </p>
          <Button
            variant="outline"
            size="lg"
            onClick={handleCheckStatus}
            disabled={checkingStatus}
            className="rounded-xl px-8"
          >
            {checkingStatus ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Verifying payment...
              </>
            ) : (
              "✓ I've paid — Unlock my dashboard"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
