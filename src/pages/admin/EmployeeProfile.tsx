import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Avatar } from "@/components/ui/CustomAvatar";
import { StatusBadge, RoleBadge, PriorityBadge } from "@/components/ui/CustomBadge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Mail, Building2, Briefcase, Clock, CheckSquare, Calendar, Loader2 } from "lucide-react";
import { format } from "date-fns";

interface Profile {
  id: string;
  full_name: string;
  department: string | null;
  title: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
}

interface AttendanceRecord {
  id: string;
  check_in: string;
  check_out: string | null;
  status: string;
  notes: string | null;
}

interface TaskRecord {
  id: string;
  title: string;
  status: string;
  priority: string;
  created_at: string;
  completed_at: string | null;
}

export default function EmployeeProfile() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<string>("employee");
  const [email, setEmail] = useState<string>("");
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      if (!id) return;

      try {
        // Fetch profile
        const { data: profileData, error: profileError } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", id)
          .single();

        if (profileError) throw profileError;
        setProfile(profileData);

        // Fetch role
        const { data: roleData } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", id)
          .single();
        if (roleData) setRole(roleData.role);

        // Fetch attendance history
        const { data: attendanceData } = await supabase
          .from("attendance")
          .select("*")
          .eq("user_id", id)
          .order("check_in", { ascending: false })
          .limit(30);
        setAttendance(attendanceData || []);

        // Fetch task history
        const { data: taskData } = await supabase
          .from("tasks")
          .select("*")
          .eq("assigned_to", id)
          .order("created_at", { ascending: false })
          .limit(30);
        setTasks(taskData || []);
      } catch (error: any) {
        toast({
          title: "Error",
          description: error.message || "Failed to load employee data",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  const calculateDuration = (checkIn: string, checkOut: string | null) => {
    if (!checkOut) return "—";
    const start = new Date(checkIn);
    const end = new Date(checkOut);
    const diff = end.getTime() - start.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m`;
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case "present":
        return "bg-success/10 text-success";
      case "late":
        return "bg-warning/10 text-warning";
      case "absent":
        return "bg-destructive/10 text-destructive";
      case "leave":
      case "on_leave":
        return "bg-info/10 text-info";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  // Calculate stats
  const presentDays = attendance.filter(a => a.status === "present").length;
  const lateDays = attendance.filter(a => a.status === "late").length;
  const absentDays = attendance.filter(a => a.status === "absent").length;
  const completedTasks = tasks.filter(t => t.status === "completed").length;
  const pendingTasks = tasks.filter(t => t.status === "pending" || t.status === "in_progress").length;

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-96">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </AdminLayout>
    );
  }

  if (!profile) {
    return (
      <AdminLayout>
        <div className="text-center py-12">
          <p className="text-muted-foreground">Employee not found</p>
          <Button onClick={() => navigate("/admin/employees")} className="mt-4">
            Back to Employees
          </Button>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6 animate-fade-in">
        {/* Back Button */}
        <Button variant="ghost" onClick={() => navigate("/admin/employees")} className="mb-4">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Employees
        </Button>

        {/* Profile Header */}
        <div className="rounded-2xl bg-card p-6 shadow-card">
          <div className="flex flex-col md:flex-row md:items-center gap-6">
            <Avatar
              size="xl"
              src={profile.avatar_url}
              fallback={profile.full_name}
            />
            <div className="flex-1">
              <div className="flex items-center gap-3 flex-wrap mb-2">
                <h1 className="text-2xl font-bold">{profile.full_name}</h1>
                <RoleBadge role={role} />
              </div>
              <div className="flex flex-wrap gap-4 text-muted-foreground">
                {profile.title && (
                  <span className="flex items-center gap-1">
                    <Briefcase className="h-4 w-4" />
                    {profile.title}
                  </span>
                )}
                {profile.department && (
                  <span className="flex items-center gap-1">
                    <Building2 className="h-4 w-4" />
                    {profile.department}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  Joined {format(new Date(profile.created_at), "MMMM yyyy")}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="rounded-xl bg-card p-4 shadow-card text-center">
            <p className="text-2xl font-bold text-success">{presentDays}</p>
            <p className="text-sm text-muted-foreground">Present</p>
          </div>
          <div className="rounded-xl bg-card p-4 shadow-card text-center">
            <p className="text-2xl font-bold text-warning">{lateDays}</p>
            <p className="text-sm text-muted-foreground">Late</p>
          </div>
          <div className="rounded-xl bg-card p-4 shadow-card text-center">
            <p className="text-2xl font-bold text-destructive">{absentDays}</p>
            <p className="text-sm text-muted-foreground">Absent</p>
          </div>
          <div className="rounded-xl bg-card p-4 shadow-card text-center">
            <p className="text-2xl font-bold text-primary">{completedTasks}</p>
            <p className="text-sm text-muted-foreground">Completed</p>
          </div>
          <div className="rounded-xl bg-card p-4 shadow-card text-center">
            <p className="text-2xl font-bold text-info">{pendingTasks}</p>
            <p className="text-sm text-muted-foreground">Pending</p>
          </div>
        </div>

        {/* History Tabs */}
        <Tabs defaultValue="attendance" className="rounded-2xl bg-card p-6 shadow-card">
          <TabsList className="grid w-full grid-cols-2 mb-4">
            <TabsTrigger value="attendance">Attendance History</TabsTrigger>
            <TabsTrigger value="tasks">Task History</TabsTrigger>
          </TabsList>

          <TabsContent value="attendance" className="space-y-3">
            {attendance.length === 0 ? (
              <div className="text-center py-8">
                <Clock className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                <p className="text-muted-foreground">No attendance records</p>
              </div>
            ) : (
              attendance.map((record) => (
                <div
                  key={record.id}
                  className="flex items-center justify-between p-4 rounded-xl bg-muted/50"
                >
                  <div>
                    <p className="font-medium">
                      {format(new Date(record.check_in), "EEEE, MMM d, yyyy")}
                    </p>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground mt-1">
                      <span>In: {format(new Date(record.check_in), "h:mm a")}</span>
                      {record.check_out && (
                        <span>Out: {format(new Date(record.check_out), "h:mm a")}</span>
                      )}
                      <span className="font-medium">
                        {calculateDuration(record.check_in, record.check_out)}
                      </span>
                    </div>
                    {record.notes && (
                      <p className="text-sm text-muted-foreground mt-1 italic">{record.notes}</p>
                    )}
                  </div>
                  <span className={`px-3 py-1 rounded-full text-sm font-medium capitalize ${getStatusColor(record.status)}`}>
                    {record.status.replace("_", " ")}
                  </span>
                </div>
              ))
            )}
          </TabsContent>

          <TabsContent value="tasks" className="space-y-3">
            {tasks.length === 0 ? (
              <div className="text-center py-8">
                <CheckSquare className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                <p className="text-muted-foreground">No tasks assigned</p>
              </div>
            ) : (
              tasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between p-4 rounded-xl bg-muted/50"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-medium">{task.title}</p>
                      <PriorityBadge priority={task.priority} />
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {task.completed_at
                        ? `Completed ${format(new Date(task.completed_at), "MMM d, yyyy")}`
                        : `Created ${format(new Date(task.created_at), "MMM d, yyyy")}`}
                    </p>
                  </div>
                  <StatusBadge status={task.status} />
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
}
