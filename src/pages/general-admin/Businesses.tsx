import { useEffect, useState } from "react";
import { GeneralAdminLayout } from "@/components/layout/GeneralAdminLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Building2, Search, Ban, CheckCircle, Loader2, MoreVertical, UserX, Pause, Play, Trash2, Download } from "lucide-react";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import { exportToExcel } from "@/lib/exportExcel";

interface Business {
  id: string;
  name: string;
  logo_url: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  is_active: boolean;
  is_suspended: boolean;
  created_at: string;
  user_count: number;
  admin_id: string | null;
  admin_name: string | null;
  admin_is_active: boolean;
}

export default function Businesses() {
  const { user } = useAuth();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBusiness, setSelectedBusiness] = useState<Business | null>(null);
  const [actionType, setActionType] = useState<"suspend" | "activate" | "pause-admin" | "resume-admin" | "delete-admin" | null>(null);
  const { toast } = useToast();

  const fetchBusinesses = async () => {
    try {
      const { data, error } = await supabase
        .from("businesses")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Fetch admin profiles for each business
      const { data: adminProfiles } = await supabase.rpc("list_platform_business_admin_profiles");

      const enriched = await Promise.all(
        (data || []).map(async (biz) => {
          const { count } = await supabase
            .from("profiles")
            .select("*", { count: "exact", head: true })
            .eq("business_id", biz.id);

          // Find admin for this business
          const { data: bizProfiles } = await supabase
            .from("profiles")
            .select("id, full_name, is_active")
            .eq("business_id", biz.id);

          const adminProfile = (bizProfiles || []).find((p) =>
            (adminProfiles || []).some((ap) => ap.id === p.id)
          );

          return {
            ...biz,
            user_count: count || 0,
            admin_id: adminProfile?.id || null,
            admin_name: adminProfile?.full_name || null,
            admin_is_active: adminProfile?.is_active ?? true,
          };
        })
      );

      setBusinesses(enriched);
    } catch (error) {
      console.error("Error fetching businesses:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBusinesses();
  }, []);

  const handleAction = async () => {
    if (!selectedBusiness || !actionType) return;
    setActionLoading(true);

    try {
      if (actionType === "suspend" || actionType === "activate") {
        const updates = actionType === "suspend"
          ? { is_suspended: true }
          : { is_suspended: false, is_active: true };

        const { error } = await supabase
          .from("businesses")
          .update(updates)
          .eq("id", selectedBusiness.id);

        if (error) throw error;

        toast({
          title: actionType === "suspend" ? "Business suspended" : "Business activated",
          description: `${selectedBusiness.name} has been ${actionType === "suspend" ? "suspended" : "activated"}.`,
        });
      } else if (actionType === "pause-admin" || actionType === "resume-admin") {
        if (!selectedBusiness.admin_id) throw new Error("No admin found for this business");

        const action = actionType === "pause-admin" ? "deactivate" : "reactivate";
        const { data: session } = await supabase.auth.getSession();
        
        const res = await supabase.functions.invoke("manage-user", {
          body: { action, user_id: selectedBusiness.admin_id },
        });

        if (res.error) throw new Error(res.error.message || "Failed to update admin status");
        if (res.data?.error) throw new Error(res.data.error);

        toast({
          title: actionType === "pause-admin" ? "Admin paused" : "Admin resumed",
          description: `${selectedBusiness.admin_name}'s account has been ${actionType === "pause-admin" ? "paused" : "reactivated"}.`,
        });
      } else if (actionType === "delete-admin") {
        if (!selectedBusiness.admin_id) throw new Error("No admin found for this business");

        const res = await supabase.functions.invoke("manage-user", {
          body: { action: "delete", user_id: selectedBusiness.admin_id },
        });

        if (res.error) throw new Error(res.error.message || "Failed to delete admin");
        if (res.data?.error) throw new Error(res.data.error);

        toast({
          title: "Admin permanently deleted",
          description: `${selectedBusiness.admin_name}'s account has been permanently deleted.`,
          variant: "destructive",
        });
      }

      fetchBusinesses();
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } finally {
      setActionLoading(false);
      setSelectedBusiness(null);
      setActionType(null);
    }
  };

  const filtered = businesses.filter(
    (b) =>
      b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.contact_email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.admin_name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleExport = async () => {
    const columns = [
      { header: "Business Name", key: "name" },
      { header: "Admin Name", key: "admin_name" },
      { header: "Admin Status", key: "admin_status" },
      { header: "Contact Email", key: "contact_email" },
      { header: "Contact Phone", key: "contact_phone" },
      { header: "Users", key: "user_count" },
      { header: "Business Status", key: "biz_status" },
      { header: "Registered", key: "created_at" },
    ];
    const data = filtered.map((b) => ({
      name: b.name,
      admin_name: b.admin_name || "N/A",
      admin_status: !b.admin_id ? "No Admin" : b.admin_is_active ? "Active" : "Paused",
      contact_email: b.contact_email || "",
      contact_phone: b.contact_phone || "",
      user_count: String(b.user_count),
      biz_status: b.is_suspended ? "Suspended" : b.is_active ? "Active" : "Pending",
      created_at: format(new Date(b.created_at), "MMM d, yyyy"),
    }));
    await exportToExcel(data, columns, `businesses-report-${format(new Date(), "yyyy-MM-dd")}`);
  };

  const getDialogContent = () => {
    switch (actionType) {
      case "suspend":
        return {
          title: "Suspend Business?",
          desc: `This will suspend "${selectedBusiness?.name}" and restrict access for all its users.`,
          btnText: "Suspend",
          destructive: true,
        };
      case "activate":
        return {
          title: "Activate Business?",
          desc: `This will activate "${selectedBusiness?.name}" and allow full access.`,
          btnText: "Activate",
          destructive: false,
        };
      case "pause-admin":
        return {
          title: "Pause Admin Account?",
          desc: `This will temporarily suspend ${selectedBusiness?.admin_name}'s admin account. They won't be able to log in until you reactivate them.`,
          btnText: "Pause Account",
          destructive: true,
        };
      case "resume-admin":
        return {
          title: "Resume Admin Account?",
          desc: `This will reactivate ${selectedBusiness?.admin_name}'s admin account, restoring their login access.`,
          btnText: "Resume Account",
          destructive: false,
        };
      case "delete-admin":
        return {
          title: "Permanently Delete Admin?",
          desc: `This will permanently delete ${selectedBusiness?.admin_name}'s account and all associated data. This action CANNOT be undone.`,
          btnText: "Delete Permanently",
          destructive: true,
        };
      default:
        return { title: "", desc: "", btnText: "", destructive: false };
    }
  };

  const dialog = getDialogContent();

  return (
    <GeneralAdminLayout>
      <div className="space-y-6 animate-fade-in">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Businesses</h1>
          <p className="text-muted-foreground mt-1">Manage all registered businesses and their admins</p>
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
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-20 bg-muted rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground">No businesses found</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((biz) => (
              <div key={biz.id} className="rounded-2xl bg-card p-5 shadow-card flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                    {biz.logo_url ? (
                      <img src={biz.logo_url} alt={biz.name} className="h-10 w-10 rounded-lg object-cover" />
                    ) : (
                      <Building2 className="h-6 w-6 text-primary" />
                    )}
                  </div>
                  <div>
                    <p className="font-semibold">{biz.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {biz.contact_email} · {biz.user_count} users · Registered {format(new Date(biz.created_at), "MMM d, yyyy")}
                    </p>
                    {biz.admin_name && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Admin: {biz.admin_name}
                        {!biz.admin_is_active && (
                          <span className="ml-1.5 text-destructive font-medium">(Paused)</span>
                        )}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {biz.is_suspended ? (
                    <span className="text-xs font-medium text-destructive bg-destructive/10 px-2.5 py-1 rounded-full">Suspended</span>
                  ) : biz.is_active ? (
                    <span className="text-xs font-medium text-success bg-success/10 px-2.5 py-1 rounded-full">Active</span>
                  ) : (
                    <span className="text-xs font-medium text-warning bg-warning/10 px-2.5 py-1 rounded-full">Pending</span>
                  )}

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {/* Business actions */}
                      {biz.is_suspended ? (
                        <DropdownMenuItem onClick={() => { setSelectedBusiness(biz); setActionType("activate"); }}>
                          <CheckCircle className="h-4 w-4 mr-2" />
                          Activate Business
                        </DropdownMenuItem>
                      ) : biz.is_active ? (
                        <DropdownMenuItem onClick={() => { setSelectedBusiness(biz); setActionType("suspend"); }} className="text-destructive focus:text-destructive">
                          <Ban className="h-4 w-4 mr-2" />
                          Suspend Business
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onClick={() => { setSelectedBusiness(biz); setActionType("activate"); }}>
                          <CheckCircle className="h-4 w-4 mr-2" />
                          Activate Business
                        </DropdownMenuItem>
                      )}

                      {/* Admin actions */}
                      {biz.admin_id && (
                        <>
                          {biz.admin_is_active ? (
                            <DropdownMenuItem onClick={() => { setSelectedBusiness(biz); setActionType("pause-admin"); }} className="text-warning focus:text-warning">
                              <Pause className="h-4 w-4 mr-2" />
                              Pause Admin Account
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onClick={() => { setSelectedBusiness(biz); setActionType("resume-admin"); }}>
                              <Play className="h-4 w-4 mr-2" />
                              Resume Admin Account
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => { setSelectedBusiness(biz); setActionType("delete-admin"); }} className="text-destructive focus:text-destructive">
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete Admin Permanently
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirmation Dialog */}
      <AlertDialog open={!!selectedBusiness && !!actionType} onOpenChange={() => { setSelectedBusiness(null); setActionType(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dialog.title}</AlertDialogTitle>
            <AlertDialogDescription>{dialog.desc}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleAction} disabled={actionLoading} className={dialog.destructive ? "bg-destructive hover:bg-destructive/90" : ""}>
              {actionLoading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {dialog.btnText}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </GeneralAdminLayout>
  );
}
