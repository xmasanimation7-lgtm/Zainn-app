import { AdminLayout } from "@/components/layout/AdminLayout";
import { useSubscription } from "@/hooks/useSubscription";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect, useMemo } from "react";
import {
  CreditCard, Calendar, Users, Crown, AlertTriangle,
  ArrowUpRight, Loader2, Shield, Clock,
} from "lucide-react";
import { format, differenceInDays } from "date-fns";

export default function AdminSubscription() {
  const { user, businessId } = useAuth();
  const { toast } = useToast();
  const sub = useSubscription();
  const [employeeCount, setEmployeeCount] = useState(0);
  const [upgradeLoading, setUpgradeLoading] = useState(false);

  useEffect(() => {
    if (!businessId) return;
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .then(({ count }) => setEmployeeCount(count || 0));
  }, [businessId]);

  const daysRemaining = useMemo(() => {
    if (sub.isLifetime) return Infinity;
    if (!sub.subscriptionEnd) return 0;
    return Math.max(0, differenceInDays(new Date(sub.subscriptionEnd), new Date()));
  }, [sub.subscriptionEnd, sub.isLifetime]);

  const statusColor = useMemo(() => {
    if (sub.status === "blocked" || sub.status === "paused") return "destructive";
    if (sub.status === "expired") return "destructive";
    if (daysRemaining <= 7 && daysRemaining > 0) return "secondary";
    return "default";
  }, [sub.status, daysRemaining]);

  const handleUpgrade = async () => {
    setUpgradeLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-checkout");
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setUpgradeLoading(false);
    }
  };

  const handleManagePortal = async () => {
    setUpgradeLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("customer-portal");
      if (error) throw error;
      if (data?.url) window.open(data.url, "_blank");
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setUpgradeLoading(false);
    }
  };

  if (sub.loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6 animate-fade-in max-w-3xl">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Subscription</h1>
          <p className="text-muted-foreground mt-1">Manage your plan and billing</p>
        </div>

        {/* Status Banner */}
        {(sub.status === "expired" || sub.status === "blocked" || sub.status === "paused") && (
          <div className="rounded-2xl bg-destructive/10 border border-destructive/30 p-5 flex items-center gap-4">
            <AlertTriangle className="h-6 w-6 text-destructive shrink-0" />
            <div className="flex-1">
              <p className="font-semibold text-destructive">
                {sub.status === "expired" && "Your subscription has expired"}
                {sub.status === "blocked" && "Your account has been blocked"}
                {sub.status === "paused" && "Your subscription is paused"}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                {sub.status === "expired" && "Please renew to continue using all features."}
                {sub.status === "blocked" && "Contact support for assistance."}
                {sub.status === "paused" && "Contact support to resume your subscription."}
              </p>
            </div>
            {sub.status === "expired" && (
              <Button onClick={handleUpgrade} disabled={upgradeLoading}>
                {upgradeLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ArrowUpRight className="h-4 w-4 mr-2" />}
                Renew Now
              </Button>
            )}
          </div>
        )}

        {/* Plan Card */}
        <div className="rounded-2xl bg-card p-6 shadow-card space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <Crown className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h2 className="text-xl font-bold">{sub.planName || "No Plan"}</h2>
                <Badge variant={statusColor as any} className="mt-1">
                  {sub.isLifetime ? "Lifetime" : (sub.status || "Inactive")}
                </Badge>
              </div>
            </div>
            {sub.subscribed && sub.paymentSource === "stripe" && (
              <Button variant="outline" onClick={handleManagePortal} disabled={upgradeLoading}>
                <CreditCard className="h-4 w-4 mr-2" />
                Manage Billing
              </Button>
            )}
          </div>

          <Separator />

          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {/* Employee Usage */}
            <div className="rounded-xl bg-muted/50 p-4 space-y-1">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Users className="h-4 w-4" />
                <span className="text-sm">Employees</span>
              </div>
              <p className="text-2xl font-bold">
                {employeeCount}
                <span className="text-base font-normal text-muted-foreground">
                  / {sub.employeeLimit ?? "∞"}
                </span>
              </p>
            </div>

            {/* Days Remaining */}
            <div className="rounded-xl bg-muted/50 p-4 space-y-1">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Clock className="h-4 w-4" />
                <span className="text-sm">Days Remaining</span>
              </div>
              <p className={`text-2xl font-bold ${daysRemaining <= 7 && daysRemaining > 0 ? "text-orange-500" : daysRemaining === 0 && !sub.isLifetime ? "text-destructive" : ""}`}>
                {sub.isLifetime ? "∞" : daysRemaining}
              </p>
            </div>

            {/* Payment Source */}
            <div className="rounded-xl bg-muted/50 p-4 space-y-1">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Shield className="h-4 w-4" />
                <span className="text-sm">Payment</span>
              </div>
              <p className="text-lg font-semibold capitalize">{sub.paymentSource || "N/A"}</p>
            </div>
          </div>

          {/* Dates */}
          {sub.subscriptionEnd && (
            <div className="flex gap-6 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                <span>Expires: {sub.isLifetime ? "Never" : format(new Date(sub.subscriptionEnd), "MMM d, yyyy")}</span>
              </div>
            </div>
          )}
        </div>

        {/* Upgrade Section */}
        {sub.subscribed && !sub.isLifetime && (
          <div className="rounded-2xl bg-card p-6 shadow-card space-y-4">
            <h3 className="font-semibold text-lg">Upgrade Plan</h3>
            <p className="text-sm text-muted-foreground">
              Need more employees or features? Upgrade to a higher plan.
            </p>
            <Button onClick={handleUpgrade} disabled={upgradeLoading} className="gradient-primary">
              {upgradeLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ArrowUpRight className="h-4 w-4 mr-2" />}
              Choose a Plan
            </Button>
          </div>
        )}

        {/* Not Subscribed */}
        {!sub.subscribed && sub.status !== "blocked" && sub.status !== "paused" && (
          <div className="rounded-2xl bg-card p-6 shadow-card text-center space-y-4">
            <Crown className="h-12 w-12 mx-auto text-primary" />
            <h3 className="font-semibold text-lg">No Active Subscription</h3>
            <p className="text-sm text-muted-foreground">Choose a plan to unlock all features.</p>
            <Button onClick={handleUpgrade} disabled={upgradeLoading} className="gradient-primary">
              {upgradeLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ArrowUpRight className="h-4 w-4 mr-2" />}
              Get Started
            </Button>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
