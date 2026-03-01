import { ReactNode, useMemo } from "react";
import { AdminSidebar } from "./AdminSidebar";
import { useSubscription } from "@/hooks/useSubscription";
import { Badge } from "@/components/ui/badge";
import { Crown } from "lucide-react";
import { differenceInDays } from "date-fns";
import { Link } from "react-router-dom";

interface AdminLayoutProps {
  children: ReactNode;
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const sub = useSubscription();

  const daysRemaining = useMemo(() => {
    if (sub.isLifetime) return Infinity;
    if (!sub.subscriptionEnd) return 0;
    return Math.max(0, differenceInDays(new Date(sub.subscriptionEnd), new Date()));
  }, [sub.subscriptionEnd, sub.isLifetime]);

  const badgeVariant = useMemo(() => {
    if (!sub.subscribed) return "destructive";
    if (sub.isLifetime) return "default";
    if (daysRemaining <= 7) return "secondary";
    return "default";
  }, [sub.subscribed, sub.isLifetime, daysRemaining]);

  return (
    <div className="flex min-h-screen bg-background">
      <AdminSidebar />
      {/* Offset for fixed sidebar - matches sidebar width */}
      <div className="ml-64 flex-1 transition-all duration-300">
        {/* Subscription Badge Header */}
        {!sub.loading && (
          <div className="sticky top-0 z-30 bg-background/80 backdrop-blur-sm border-b px-4 md:px-8 py-2 flex justify-end">
            <Link to="/admin/subscription">
              <Badge variant={badgeVariant as any} className="gap-1.5 cursor-pointer hover:opacity-80 transition-opacity">
                <Crown className="h-3 w-3" />
                {sub.planName || "No Plan"}
                {sub.subscribed && !sub.isLifetime && (
                  <span className="ml-1 text-[10px] opacity-75">
                    {daysRemaining}d left
                  </span>
                )}
                {sub.isLifetime && <span className="ml-1 text-[10px] opacity-75">∞</span>}
              </Badge>
            </Link>
          </div>
        )}
        <main className="h-[calc(100vh-40px)] overflow-y-auto">
          <div className="container py-6 px-4 md:px-8 max-w-7xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
