import { useEffect, useState } from "react";
import { GeneralAdminLayout } from "@/components/layout/GeneralAdminLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Search, Download, Loader2, CreditCard, Edit, Pause, Play, Ban, CheckCircle, Crown, Infinity } from "lucide-react";
import { format, differenceInDays } from "date-fns";
import { exportToExcel } from "@/lib/exportExcel";

interface SubscriptionRow {
  id: string;
  business_id: string;
  business_name: string;
  admin_name: string | null;
  admin_email: string | null;
  plan_name: string | null;
  plan_product_id: string | null;
  employee_limit: number | null;
  status: string;
  payment_source: string;
  start_date: string | null;
  expiration_date: string | null;
  is_lifetime: boolean;
  employees_used: number;
  stripe_subscription_id: string | null;
  notes: string | null;
}

const PLANS = [
  { name: "Zainn Solo", productId: "prod_TzDSt86YHnTO4P", limit: 1, price: 29 },
  { name: "Zainn Crew", productId: "prod_TzDTOaTMsJ8WVJ", limit: 5, price: 79 },
  { name: "Zainn Team", productId: "prod_TzDTSIHFONWSyB", limit: 20, price: 249 },
  { name: "Zainn Operator", productId: "prod_zainn_operator", limit: 50, price: 599 },
  { name: "Zainn Enterprise", productId: "prod_zainn_enterprise", limit: null, price: null },
];

export default function Subscriptions() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState<SubscriptionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [editRow, setEditRow] = useState<SubscriptionRow | null>(null);
  const [actionRow, setActionRow] = useState<{ row: SubscriptionRow; action: string } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Edit form state
  const [editPlan, setEditPlan] = useState("");
  const [editExpiry, setEditExpiry] = useState("");
  const [editLifetime, setEditLifetime] = useState(false);
  const [editNotes, setEditNotes] = useState("");

  const fetchData = async () => {
    try {
      // Fetch all businesses
      const { data: businesses, error: bizErr } = await supabase
        .from("businesses")
        .select("id, name, contact_email")
        .order("created_at", { ascending: false });
      if (bizErr) throw bizErr;

      // Fetch all subscriptions
      const { data: subs } = await supabase
        .from("subscriptions")
        .select("*");

      // Fetch admin profiles
      const { data: adminProfiles } = await supabase.rpc("list_platform_business_admin_profiles");

      // Fetch user counts
      const { data: userCounts } = await supabase.rpc("platform_business_user_counts");

      const subMap = new Map((subs || []).map((s: any) => [s.business_id, s]));
      const countMap = new Map((userCounts || []).map((c: any) => [c.business_id, Number(c.user_count)]));

      const enriched: SubscriptionRow[] = await Promise.all(
        (businesses || []).map(async (biz) => {
          const sub = subMap.get(biz.id) as any;

          // Find admin for this business
          const { data: bizProfiles } = await supabase
            .from("profiles")
            .select("id, full_name")
            .eq("business_id", biz.id);

          const adminProfile = (bizProfiles || []).find((p: any) =>
            (adminProfiles || []).some((ap: any) => ap.id === p.id)
          );

          const totalUsers = countMap.get(biz.id) || 0;

          return {
            id: sub?.id || "",
            business_id: biz.id,
            business_name: biz.name,
            admin_name: adminProfile?.full_name || null,
            admin_email: biz.contact_email || null,
            plan_name: sub?.plan_name || null,
            plan_product_id: sub?.plan_product_id || null,
            employee_limit: sub?.employee_limit ?? null,
            status: sub?.status || "expired",
            payment_source: sub?.payment_source || "none",
            start_date: sub?.start_date || null,
            expiration_date: sub?.expiration_date || null,
            is_lifetime: sub?.is_lifetime || false,
            employees_used: Math.max(0, totalUsers - 1), // exclude admin
            stripe_subscription_id: sub?.stripe_subscription_id || null,
            notes: sub?.notes || null,
          };
        })
      );

      setRows(enriched);
    } catch (err: any) {
      console.error("Error fetching subscription data:", err);
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openEdit = (row: SubscriptionRow) => {
    setEditRow(row);
    const plan = PLANS.find((p) => p.productId === row.plan_product_id);
    setEditPlan(plan?.productId || "");
    setEditExpiry(row.expiration_date ? format(new Date(row.expiration_date), "yyyy-MM-dd") : "");
    setEditLifetime(row.is_lifetime);
    setEditNotes(row.notes || "");
  };

  const handleSaveAssignment = async () => {
    if (!editRow || !user) return;
    setActionLoading(true);
    try {
      const plan = PLANS.find((p) => p.productId === editPlan);
      if (!plan && editPlan) throw new Error("Invalid plan selected");

      const upsertData: any = {
        business_id: editRow.business_id,
        plan_product_id: plan?.productId || null,
        plan_name: plan?.name || null,
        employee_limit: plan?.limit ?? null,
        status: editLifetime ? "lifetime" : "active_manual",
        payment_source: "manual",
        is_lifetime: editLifetime,
        expiration_date: editLifetime ? null : (editExpiry ? new Date(editExpiry).toISOString() : null),
        assigned_by: user.id,
        notes: editNotes || null,
        start_date: editRow.start_date || new Date().toISOString(),
      };

      const { error } = await supabase
        .from("subscriptions")
        .upsert(upsertData, { onConflict: "business_id" });

      if (error) throw error;

      // Activate business
      await supabase.from("businesses").update({ is_active: true }).eq("id", editRow.business_id);

      toast({ title: "Subscription updated", description: `${editRow.business_name} subscription has been updated.` });
      setEditRow(null);
      fetchData();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleQuickAction = async () => {
    if (!actionRow || !user) return;
    setActionLoading(true);
    const { row, action } = actionRow;
    try {
      if (action === "pause") {
        await supabase.from("subscriptions").update({ status: "paused" }).eq("business_id", row.business_id);
        await supabase.from("businesses").update({ is_active: false }).eq("id", row.business_id);
      } else if (action === "resume") {
        const newStatus = row.is_lifetime ? "lifetime" : (row.payment_source === "manual" ? "active_manual" : "active");
        await supabase.from("subscriptions").update({ status: newStatus }).eq("business_id", row.business_id);
        await supabase.from("businesses").update({ is_active: true }).eq("id", row.business_id);
      } else if (action === "block") {
        await supabase.from("subscriptions").update({ status: "blocked" }).eq("business_id", row.business_id);
        await supabase.from("businesses").update({ is_active: false, is_suspended: true }).eq("id", row.business_id);
      } else if (action === "unblock") {
        const newStatus = row.is_lifetime ? "lifetime" : (row.payment_source === "manual" ? "active_manual" : "active");
        await supabase.from("subscriptions").update({ status: newStatus }).eq("business_id", row.business_id);
        await supabase.from("businesses").update({ is_active: true, is_suspended: false }).eq("id", row.business_id);
      } else if (action === "lifetime") {
        await supabase.from("subscriptions").upsert({
          business_id: row.business_id,
          is_lifetime: true,
          status: "lifetime",
          payment_source: "manual",
          expiration_date: null,
          assigned_by: user.id,
          plan_product_id: row.plan_product_id,
          plan_name: row.plan_name,
          employee_limit: row.employee_limit,
          start_date: row.start_date || new Date().toISOString(),
        }, { onConflict: "business_id" });
        await supabase.from("businesses").update({ is_active: true }).eq("id", row.business_id);
      }

      toast({ title: "Action completed", description: `${action} applied to ${row.business_name}` });
      setActionRow(null);
      fetchData();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(false);
    }
  };

  const filtered = rows.filter(
    (r) =>
      r.business_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.admin_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.admin_email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getDaysRemaining = (row: SubscriptionRow) => {
    if (row.is_lifetime) return "∞";
    if (!row.expiration_date) return "—";
    const days = differenceInDays(new Date(row.expiration_date), new Date());
    if (days < 0) return "Expired";
    return `${days}d`;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
      case "active_manual":
        return "text-success bg-success/10";
      case "lifetime":
        return "text-primary bg-primary/10";
      case "paused":
        return "text-warning bg-warning/10";
      case "blocked":
      case "expired":
        return "text-destructive bg-destructive/10";
      default:
        return "text-muted-foreground bg-muted";
    }
  };

  const handleExport = async () => {
    const columns = [
      { header: "Business", key: "business_name" },
      { header: "Admin", key: "admin_name" },
      { header: "Plan", key: "plan_name" },
      { header: "Status", key: "status" },
      { header: "Employees", key: "employees" },
      { header: "Start", key: "start_date" },
      { header: "Expiry", key: "expiration_date" },
      { header: "Days Left", key: "days_remaining" },
      { header: "Source", key: "payment_source" },
    ];
    const data = filtered.map((r) => ({
      business_name: r.business_name,
      admin_name: r.admin_name || "N/A",
      plan_name: r.plan_name || "None",
      status: r.status,
      employees: `${r.employees_used}/${r.employee_limit ?? "∞"}`,
      start_date: r.start_date ? format(new Date(r.start_date), "MMM d, yyyy") : "—",
      expiration_date: r.expiration_date ? format(new Date(r.expiration_date), "MMM d, yyyy") : "—",
      days_remaining: getDaysRemaining(r),
      payment_source: r.payment_source,
    }));
    await exportToExcel(data, columns, `subscriptions-report-${format(new Date(), "yyyy-MM-dd")}`);
  };

  const actionDialogContent: Record<string, { title: string; desc: string; destructive: boolean }> = {
    pause: { title: "Pause Subscription?", desc: `This will pause ${actionRow?.row.business_name}'s subscription and restrict access.`, destructive: true },
    resume: { title: "Resume Subscription?", desc: `This will resume ${actionRow?.row.business_name}'s subscription and restore access.`, destructive: false },
    block: { title: "Block Business?", desc: `This will block ${actionRow?.row.business_name} and suspend all access.`, destructive: true },
    unblock: { title: "Unblock Business?", desc: `This will unblock ${actionRow?.row.business_name} and restore access.`, destructive: false },
    lifetime: { title: "Grant Lifetime Access?", desc: `This will grant ${actionRow?.row.business_name} permanent access with no expiration.`, destructive: false },
  };

  const currentDialog = actionRow ? actionDialogContent[actionRow.action] : null;

  return (
    <GeneralAdminLayout>
      <div className="space-y-6 animate-fade-in">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Subscriptions</h1>
          <p className="text-muted-foreground mt-1">Manage subscription plans and access for all businesses</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search businesses or admins..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10" />
          </div>
          <Button variant="outline" onClick={handleExport} disabled={filtered.length === 0}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => <div key={i} className="h-20 bg-muted rounded-xl animate-pulse" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12">
            <CreditCard className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No businesses found</p>
          </div>
        ) : (
          <div className="rounded-2xl bg-card shadow-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left p-4 font-semibold">Business</th>
                    <th className="text-left p-4 font-semibold">Plan</th>
                    <th className="text-left p-4 font-semibold">Status</th>
                    <th className="text-left p-4 font-semibold">Employees</th>
                    <th className="text-left p-4 font-semibold">Expiry</th>
                    <th className="text-left p-4 font-semibold">Days Left</th>
                    <th className="text-left p-4 font-semibold">Source</th>
                    <th className="text-right p-4 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.business_id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                      <td className="p-4">
                        <p className="font-medium">{row.business_name}</p>
                        <p className="text-xs text-muted-foreground">{row.admin_name || "No admin"}</p>
                      </td>
                      <td className="p-4">
                        <span className="text-sm">{row.plan_name || "None"}</span>
                      </td>
                      <td className="p-4">
                        <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${getStatusColor(row.status)}`}>
                          {row.status === "active_manual" ? "Active (Manual)" : row.status.charAt(0).toUpperCase() + row.status.slice(1)}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className={`text-sm ${row.employee_limit !== null && row.employees_used >= row.employee_limit ? "text-destructive font-medium" : ""}`}>
                          {row.employees_used}/{row.employee_limit ?? "∞"}
                        </span>
                      </td>
                      <td className="p-4 text-sm text-muted-foreground">
                        {row.is_lifetime ? "Never" : row.expiration_date ? format(new Date(row.expiration_date), "MMM d, yyyy") : "—"}
                      </td>
                      <td className="p-4">
                        <span className={`text-sm font-medium ${getDaysRemaining(row) === "Expired" ? "text-destructive" : ""}`}>
                          {getDaysRemaining(row)}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className="text-xs text-muted-foreground capitalize">{row.payment_source}</span>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(row)} title="Assign/Edit Plan">
                            <Edit className="h-4 w-4" />
                          </Button>
                          {row.is_lifetime ? null : (
                            <Button variant="ghost" size="icon" onClick={() => setActionRow({ row, action: "lifetime" })} title="Grant Lifetime">
                              <Infinity className="h-4 w-4" />
                            </Button>
                          )}
                          {row.status === "paused" ? (
                            <Button variant="ghost" size="icon" onClick={() => setActionRow({ row, action: "resume" })} title="Resume">
                              <Play className="h-4 w-4 text-success" />
                            </Button>
                          ) : (row.status === "active" || row.status === "active_manual" || row.status === "lifetime") ? (
                            <Button variant="ghost" size="icon" onClick={() => setActionRow({ row, action: "pause" })} title="Pause">
                              <Pause className="h-4 w-4 text-warning" />
                            </Button>
                          ) : null}
                          {row.status === "blocked" ? (
                            <Button variant="ghost" size="icon" onClick={() => setActionRow({ row, action: "unblock" })} title="Unblock">
                              <CheckCircle className="h-4 w-4 text-success" />
                            </Button>
                          ) : row.status !== "blocked" ? (
                            <Button variant="ghost" size="icon" onClick={() => setActionRow({ row, action: "block" })} title="Block">
                              <Ban className="h-4 w-4 text-destructive" />
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Edit/Assign Dialog */}
      <Dialog open={!!editRow} onOpenChange={() => setEditRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Subscription — {editRow?.business_name}</DialogTitle>
            <DialogDescription>Assign or modify subscription plan for this business.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Plan</Label>
              <Select value={editPlan} onValueChange={setEditPlan}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a plan" />
                </SelectTrigger>
                <SelectContent>
                  {PLANS.map((p) => (
                    <SelectItem key={p.productId} value={p.productId}>
                      {p.name} — {p.limit ? `${p.limit} employees` : "Unlimited"} {p.price ? `($${p.price}/mo)` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between">
              <Label>Lifetime Access</Label>
              <Switch checked={editLifetime} onCheckedChange={setEditLifetime} />
            </div>

            {!editLifetime && (
              <div className="space-y-2">
                <Label>Expiration Date</Label>
                <Input type="date" value={editExpiry} onChange={(e) => setEditExpiry(e.target.value)} />
              </div>
            )}

            <div className="space-y-2">
              <Label>Notes</Label>
              <Input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} placeholder="Optional notes..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditRow(null)}>Cancel</Button>
            <Button onClick={handleSaveAssignment} disabled={actionLoading || !editPlan}>
              {actionLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save & Activate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Quick Action Dialog */}
      <AlertDialog open={!!actionRow} onOpenChange={() => setActionRow(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{currentDialog?.title}</AlertDialogTitle>
            <AlertDialogDescription>{currentDialog?.desc}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleQuickAction}
              disabled={actionLoading}
              className={currentDialog?.destructive ? "bg-destructive hover:bg-destructive/90" : ""}
            >
              {actionLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </GeneralAdminLayout>
  );
}
