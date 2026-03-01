import { useEffect, useState } from "react";
import { GeneralAdminLayout } from "@/components/layout/GeneralAdminLayout";
import { StatCard } from "@/components/ui/StatCard";
import { supabase } from "@/integrations/supabase/client";
import { Building2, Users, ShieldCheck, AlertTriangle } from "lucide-react";
import { format } from "date-fns";

interface PlatformStats {
  totalBusinesses: number;
  activeBusinesses: number;
  suspendedBusinesses: number;
  totalUsers: number;
}

interface BusinessSummary {
  id: string;
  name: string;
  logo_url: string | null;
  contact_email: string | null;
  is_active: boolean;
  is_suspended: boolean;
  created_at: string;
  user_count: number;
}

export default function GeneralAdminDashboard() {
  const [stats, setStats] = useState<PlatformStats>({
    totalBusinesses: 0,
    activeBusinesses: 0,
    suspendedBusinesses: 0,
    totalUsers: 0,
  });
  const [businesses, setBusinesses] = useState<BusinessSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch all businesses
        const { data: businessData, error: bizError } = await supabase
          .from("businesses")
          .select("*")
          .order("created_at", { ascending: false });

        if (bizError) throw bizError;

        const allBusinesses = businessData || [];
        const active = allBusinesses.filter((b) => b.is_active && !b.is_suspended);
        const suspended = allBusinesses.filter((b) => b.is_suspended);

        // Fetch user counts per business
        const businessSummaries: BusinessSummary[] = await Promise.all(
          allBusinesses.map(async (biz) => {
            const { count } = await supabase
              .from("profiles")
              .select("*", { count: "exact", head: true })
              .eq("business_id", biz.id);
            return { ...biz, user_count: count || 0 };
          })
        );

        const totalUsers = businessSummaries.reduce((sum, b) => sum + b.user_count, 0);

        setStats({
          totalBusinesses: allBusinesses.length,
          activeBusinesses: active.length,
          suspendedBusinesses: suspended.length,
          totalUsers,
        });
        setBusinesses(businessSummaries);
      } catch (error) {
        console.error("Error fetching platform data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  return (
    <GeneralAdminLayout>
      <div className="space-y-8 animate-fade-in">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Platform Overview</h1>
          <p className="text-muted-foreground mt-1">
            Monitor all businesses on the Zainn platform
          </p>
        </div>

        {/* Stats */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Total Businesses"
            value={stats.totalBusinesses}
            icon={Building2}
            variant="primary"
          />
          <StatCard
            title="Active Businesses"
            value={stats.activeBusinesses}
            icon={ShieldCheck}
          />
          <StatCard
            title="Suspended"
            value={stats.suspendedBusinesses}
            icon={AlertTriangle}
          />
          <StatCard
            title="Total Users"
            value={stats.totalUsers}
            icon={Users}
          />
        </div>

        {/* Business List */}
        <div className="rounded-2xl bg-card p-6 shadow-card">
          <h2 className="text-lg font-semibold mb-4">Registered Businesses</h2>
          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-16 bg-muted rounded-xl animate-pulse" />
              ))}
            </div>
          ) : businesses.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">No businesses registered yet</p>
          ) : (
            <div className="space-y-3">
              {businesses.map((biz) => (
                <div
                  key={biz.id}
                  className="flex items-center justify-between p-4 rounded-xl bg-muted/50 hover:bg-muted transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      {biz.logo_url ? (
                        <img src={biz.logo_url} alt={biz.name} className="h-8 w-8 rounded object-cover" />
                      ) : (
                        <Building2 className="h-5 w-5 text-primary" />
                      )}
                    </div>
                    <div>
                      <p className="font-medium">{biz.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {biz.contact_email} · {biz.user_count} users
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(biz.created_at), "MMM d, yyyy")}
                    </span>
                    {biz.is_suspended ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive">
                        Suspended
                      </span>
                    ) : biz.is_active ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2.5 py-0.5 text-xs font-medium text-warning">
                        Pending
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </GeneralAdminLayout>
  );
}
