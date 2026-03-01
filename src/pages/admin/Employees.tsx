import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Avatar } from "@/components/ui/CustomAvatar";
import { RoleBadge } from "@/components/ui/CustomBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Plus, Search, MoreVertical, Pencil, Trash2, Loader2, AlertTriangle, Eye, FileSpreadsheet, KeyRound, Ban, Play } from "lucide-react";
import { exportToExcel } from "@/lib/exportExcel";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";

interface Employee {
  id: string;
  full_name: string;
  department: string | null;
  title: string | null;
  avatar_url: string | null;
  is_active: boolean;
  email?: string;
  role?: string;
}

const employeeSchema = z.object({
  email: z.string().email("Valid email required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  full_name: z.string().min(2, "Name must be at least 2 characters"),
  department: z.string().optional(),
  title: z.string().optional(),
});

export default function Employees() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"active" | "paused">("active");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isPauseOpen, setIsPauseOpen] = useState(false);
  const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [pauseLoading, setPauseLoading] = useState(false);
  const [resetPasswordLoading, setResetPasswordLoading] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Form state
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    full_name: "",
    department: "",
    title: "",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchEmployees = async () => {
    try {
      // Fetch ALL profiles (active + inactive) so we can show both tabs
      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("*")
        .order("full_name", { ascending: true });

      if (profilesError) throw profilesError;

      // Fetch roles for each profile
      const employeesWithRoles = await Promise.all(
        (profiles || []).map(async (profile) => {
          const { data: roleData } = await supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", profile.id)
            .single();
          return { ...profile, role: roleData?.role || "employee" };
        })
      );

      setEmployees(employeesWithRoles);
    } catch (error) {
      console.error("Error fetching employees:", error);
      toast({
        title: "Error",
        description: "Failed to load employees",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const handleCreateEmployee = async () => {
    setFormErrors({});

    const result = employeeSchema.safeParse(formData);
    if (!result.success) {
      const errors: Record<string, string> = {};
      result.error.errors.forEach((err) => {
        errors[err.path[0] as string] = err.message;
      });
      setFormErrors(errors);
      return;
    }

    setFormLoading(true);

    try {
      const response = await supabase.functions.invoke("manage-user", {
        body: {
          action: "create",
          email: formData.email,
          password: formData.password,
          full_name: formData.full_name,
          department: formData.department || null,
          title: formData.title || null,
        },
      });

      if (response.error) throw new Error(response.error.message);
      if (response.data?.error) throw new Error(response.data.error);

      toast({
        title: "Employee created",
        description: `${formData.full_name} has been added successfully. They can log in immediately.`,
      });

      setIsCreateOpen(false);
      setFormData({ email: "", password: "", full_name: "", department: "", title: "" });
      fetchEmployees();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to create employee",
        variant: "destructive",
      });
    } finally {
      setFormLoading(false);
    }
  };

  const handleUpdateEmployee = async () => {
    if (!selectedEmployee) return;

    setFormLoading(true);

    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: formData.full_name,
          department: formData.department || null,
          title: formData.title || null,
        })
        .eq("id", selectedEmployee.id);

      if (error) throw error;

      toast({
        title: "Employee updated",
        description: "Profile has been updated successfully.",
      });

      setIsEditOpen(false);
      setSelectedEmployee(null);
      fetchEmployees();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update employee",
        variant: "destructive",
      });
    } finally {
      setFormLoading(false);
    }
  };

  const handlePauseEmployee = async () => {
    if (!selectedEmployee) return;
    setPauseLoading(true);

    try {
      const response = await supabase.functions.invoke("manage-user", {
        body: { action: "deactivate", user_id: selectedEmployee.id },
      });

      if (response.error) throw new Error(response.error.message);
      if (response.data?.error) throw new Error(response.data.error);

      toast({
        title: "Account paused",
        description: `${selectedEmployee.full_name}'s account has been suspended. They will not be able to log in until reactivated.`,
      });

      setIsPauseOpen(false);
      setSelectedEmployee(null);
      fetchEmployees();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to pause account",
        variant: "destructive",
      });
    } finally {
      setPauseLoading(false);
    }
  };

  const handleResumeEmployee = async (emp: Employee) => {
    setPauseLoading(true);

    try {
      const response = await supabase.functions.invoke("manage-user", {
        body: { action: "reactivate", user_id: emp.id },
      });

      if (response.error) throw new Error(response.error.message);
      if (response.data?.error) throw new Error(response.data.error);

      toast({
        title: "Account reactivated",
        description: `${emp.full_name}'s account has been reactivated. They can now log in again.`,
      });

      fetchEmployees();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to reactivate account",
        variant: "destructive",
      });
    } finally {
      setPauseLoading(false);
    }
  };

  const handlePermanentDelete = async () => {
    if (!selectedEmployee) return;

    setDeleteLoading(true);

    try {
      const response = await supabase.functions.invoke("manage-user", {
        body: {
          action: "delete",
          user_id: selectedEmployee.id,
        },
      });

      if (response.error) throw new Error(response.error.message);
      if (response.data?.error) throw new Error(response.data.error);

      toast({
        title: "User permanently deleted",
        description: `${selectedEmployee.full_name} and all associated data have been permanently removed.`,
      });

      setIsDeleteOpen(false);
      setSelectedEmployee(null);
      fetchEmployees();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete user",
        variant: "destructive",
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const openEditDialog = (employee: Employee) => {
    setSelectedEmployee(employee);
    setFormData({
      email: "",
      password: "",
      full_name: employee.full_name,
      department: employee.department || "",
      title: employee.title || "",
    });
    setIsEditOpen(true);
  };

  const openDeleteDialog = (employee: Employee) => {
    setSelectedEmployee(employee);
    setIsDeleteOpen(true);
  };

  const openPauseDialog = (employee: Employee) => {
    setSelectedEmployee(employee);
    setIsPauseOpen(true);
  };

  const openResetPasswordDialog = (employee: Employee) => {
    setSelectedEmployee(employee);
    setNewPassword("");
    setIsResetPasswordOpen(true);
  };

  const handleResetPassword = async () => {
    if (!selectedEmployee || !newPassword) return;
    if (newPassword.length < 6) {
      toast({ title: "Error", description: "Password must be at least 6 characters", variant: "destructive" });
      return;
    }
    setResetPasswordLoading(true);
    try {
      const response = await supabase.functions.invoke("manage-user", {
        body: { action: "reset-password", user_id: selectedEmployee.id, new_password: newPassword },
      });
      if (response.error) throw new Error(response.error.message);
      if (response.data?.error) throw new Error(response.data.error);
      toast({ title: "Password reset", description: `Password for ${selectedEmployee.full_name} has been updated.` });
      setIsResetPasswordOpen(false);
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } finally {
      setResetPasswordLoading(false);
    }
  };

  // Filter by tab + search, exclude self (admin)
  const filteredEmployees = employees.filter((emp) => {
    // Don't show the current admin user in the list
    if (emp.id === user?.id) return false;
    
    const matchesTab = activeTab === "active" ? emp.is_active : !emp.is_active;
    const matchesSearch =
      emp.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.department?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.title?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const activeCount = employees.filter((e) => e.is_active && e.id !== user?.id).length;
  const pausedCount = employees.filter((e) => !e.is_active && e.id !== user?.id).length;

  return (
    <AdminLayout>
      <div className="space-y-6 animate-fade-in">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Employees</h1>
            <p className="text-muted-foreground mt-1">
              Manage your team members
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => {
                const data = filteredEmployees.map((emp) => ({
                  name: emp.full_name,
                  department: emp.department || "N/A",
                  title: emp.title || "N/A",
                  role: emp.role || "employee",
                  status: emp.is_active ? "Active" : "Paused",
                }));
                exportToExcel(data, [
                  { header: "Full Name", key: "name" },
                  { header: "Department", key: "department" },
                  { header: "Job Title", key: "title" },
                  { header: "Role", key: "role" },
                  { header: "Status", key: "status" },
                ], "employees_export");
              }}
              disabled={filteredEmployees.length === 0}
            >
              <FileSpreadsheet className="h-4 w-4 mr-2" />
              Export
            </Button>

          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button className="gradient-primary">
                <Plus className="h-4 w-4 mr-2" />
                Add Employee
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Add New Employee</DialogTitle>
                <DialogDescription>
                  Create a new employee account. They will receive login credentials.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="employee@company.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className={formErrors.email ? "border-destructive" : ""}
                  />
                  {formErrors.email && (
                    <p className="text-sm text-destructive">{formErrors.email}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className={formErrors.password ? "border-destructive" : ""}
                  />
                  {formErrors.password && (
                    <p className="text-sm text-destructive">{formErrors.password}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="full_name">Full Name</Label>
                  <Input
                    id="full_name"
                    placeholder="John Doe"
                    value={formData.full_name}
                    onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                    className={formErrors.full_name ? "border-destructive" : ""}
                  />
                  {formErrors.full_name && (
                    <p className="text-sm text-destructive">{formErrors.full_name}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="department">Department</Label>
                  <Input
                    id="department"
                    placeholder="Engineering"
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="title">Job Title</Label>
                  <Input
                    id="title"
                    placeholder="Software Engineer"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleCreateEmployee} disabled={formLoading}>
                  {formLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Create Employee"
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        {/* Tabs + Search */}
        <div className="flex flex-col sm:flex-row gap-4 sm:items-center">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "active" | "paused")} className="w-full sm:w-auto">
            <TabsList>
              <TabsTrigger value="active" className="gap-2">
                Active
                {activeCount > 0 && <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-xs font-medium">{activeCount}</span>}
              </TabsTrigger>
              <TabsTrigger value="paused" className="gap-2">
                Paused
                {pausedCount > 0 && <span className="rounded-full bg-warning/10 text-warning px-2 py-0.5 text-xs font-medium">{pausedCount}</span>}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search employees..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {/* Employees Grid */}
        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="rounded-2xl bg-card p-6 animate-pulse">
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 rounded-full bg-muted" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-muted rounded w-3/4" />
                    <div className="h-3 bg-muted rounded w-1/2" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground">
              {activeTab === "paused" ? "No paused employees" : "No employees found"}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredEmployees.map((employee) => (
              <div
                key={employee.id}
                className={`rounded-2xl bg-card p-6 shadow-card transition-all duration-200 hover:shadow-lg ${!employee.is_active ? 'opacity-75 border border-warning/30' : ''}`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-4">
                    <Avatar
                      size="lg"
                      src={employee.avatar_url}
                      fallback={employee.full_name}
                    />
                    <div>
                      <h3 className="font-semibold">{employee.full_name}</h3>
                      <p className="text-sm text-muted-foreground">
                        {employee.title || "No title"}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {employee.department || "No department"}
                      </p>
                    </div>
                  </div>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => navigate(`/admin/employee/${employee.id}`)}>
                        <Eye className="h-4 w-4 mr-2" />
                        View Profile
                      </DropdownMenuItem>

                      {employee.is_active ? (
                        <>
                          <DropdownMenuItem onClick={() => openEditDialog(employee)}>
                            <Pencil className="h-4 w-4 mr-2" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => openResetPasswordDialog(employee)}>
                            <KeyRound className="h-4 w-4 mr-2" />
                            Reset Password
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => openPauseDialog(employee)}
                            className="text-warning focus:text-warning"
                          >
                            <Ban className="h-4 w-4 mr-2" />
                            Pause Account
                          </DropdownMenuItem>
                        </>
                      ) : (
                        <DropdownMenuItem
                          onClick={() => handleResumeEmployee(employee)}
                          className="text-primary focus:text-primary"
                        >
                          <Play className="h-4 w-4 mr-2" />
                          Resume Account
                        </DropdownMenuItem>
                      )}

                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => openDeleteDialog(employee)}
                        className="text-destructive focus:text-destructive"
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete Permanently
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <RoleBadge role={employee.role || "employee"} />
                  {!employee.is_active && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2.5 py-0.5 text-xs font-medium text-warning">
                      <Ban className="h-3 w-3" />
                      Paused
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Edit Dialog */}
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Edit Employee</DialogTitle>
              <DialogDescription>
                Update employee information
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="edit_full_name">Full Name</Label>
                <Input
                  id="edit_full_name"
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit_department">Department</Label>
                <Input
                  id="edit_department"
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit_title">Job Title</Label>
                <Input
                  id="edit_title"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleUpdateEmployee} disabled={formLoading}>
                {formLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Pause Account Confirmation */}
        <AlertDialog open={isPauseOpen} onOpenChange={setIsPauseOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="h-12 w-12 rounded-full bg-warning/10 flex items-center justify-center">
                  <Ban className="h-6 w-6 text-warning" />
                </div>
                <AlertDialogTitle className="text-xl">Pause Employee Account</AlertDialogTitle>
              </div>
              <AlertDialogDescription className="text-base">
                You are about to suspend <strong className="text-foreground">{selectedEmployee?.full_name}</strong>'s account.
                <br /><br />
                <strong className="text-foreground">What happens when an account is paused:</strong>
                <ul className="list-disc list-inside mt-2 space-y-1 text-muted-foreground">
                  <li>The employee will be immediately logged out</li>
                  <li>They will not be able to sign in</li>
                  <li>They will see a "suspended" message on the login page</li>
                  <li>All their data is preserved</li>
                  <li>You can reactivate their account at any time</li>
                </ul>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handlePauseEmployee}
                disabled={pauseLoading}
                className="bg-warning text-warning-foreground hover:bg-warning/90"
              >
                {pauseLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Pausing...
                  </>
                ) : (
                  "Pause Account"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Permanent Delete Confirmation Dialog */}
        <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center">
                  <AlertTriangle className="h-6 w-6 text-destructive" />
                </div>
                <AlertDialogTitle className="text-xl">Permanently Delete User</AlertDialogTitle>
              </div>
              <AlertDialogDescription className="text-base">
                <strong className="text-foreground">This action cannot be undone.</strong>
                <br /><br />
                You are about to permanently delete <strong className="text-foreground">{selectedEmployee?.full_name}</strong> and all their associated data including:
                <ul className="list-disc list-inside mt-2 space-y-1 text-muted-foreground">
                  <li>Profile information</li>
                  <li>Attendance records</li>
                  <li>Task history</li>
                  <li>Notifications</li>
                  <li>GPS logs</li>
                  <li>Account access</li>
                </ul>
                <br />
                The account will be deleted forever with no possibility of recovery. If they try to log in, they will be told their account has been deleted.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handlePermanentDelete}
                disabled={deleteLoading}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleteLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  "Delete Permanently"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Reset Password Dialog */}
        <Dialog open={isResetPasswordOpen} onOpenChange={setIsResetPasswordOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Reset Employee Password</DialogTitle>
              <DialogDescription>
                Set a new password for <strong>{selectedEmployee?.full_name}</strong>. They will need to use the new password to log in.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="reset_password">New Password</Label>
                <Input
                  id="reset_password"
                  type="password"
                  placeholder="••••••••"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">Minimum 6 characters</p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsResetPasswordOpen(false)}>Cancel</Button>
              <Button onClick={handleResetPassword} disabled={resetPasswordLoading || newPassword.length < 6}>
                {resetPasswordLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Resetting...</> : "Reset Password"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}
