import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { StatusBadge, PriorityBadge } from "@/components/ui/CustomBadge";
import { Avatar } from "@/components/ui/CustomAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { FileUploader } from "@/components/ui/FileUploader";
import { TaskAttachmentList } from "@/components/ui/TaskAttachmentList";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Plus, Search, MoreVertical, Pencil, Trash2, Loader2, Calendar, Paperclip, Eye, Image, FileText, File, FileSpreadsheet, Upload, CheckCircle, XCircle, AlertCircle, MapPin } from "lucide-react";
import { format } from "date-fns";
import { exportToExcel } from "@/lib/exportExcel";

interface Task {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  due_date: string | null;
  assigned_to: string | null;
  created_at: string;
  attachment_urls: string[] | null;
  assignee?: { full_name: string; avatar_url: string | null };
}

interface TaskProof {
  id: string;
  status: string;
  description: string;
  attachment_urls: string[] | null;
  created_at: string;
  employee_id: string;
  admin_note: string | null;
  employee?: { full_name: string; avatar_url: string | null };
}

interface GpsLog {
  latitude: number;
  longitude: number;
  event_type: string | null;
  recorded_at: string;
}

interface Employee {
  id: string;
  full_name: string;
  avatar_url: string | null;
}

interface UploadedFile {
  name: string;
  url: string;
  type: string;
}

export default function Tasks() {
  const { user, businessId } = useAuth();
  const { toast } = useToast();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [attachments, setAttachments] = useState<UploadedFile[]>([]);
  const [taskProofs, setTaskProofs] = useState<TaskProof[]>([]);
  const [loadingProofs, setLoadingProofs] = useState(false);
  const [reviewingProof, setReviewingProof] = useState(false);
  const [proofNote, setProofNote] = useState("");
  const [taskGpsLogs, setTaskGpsLogs] = useState<GpsLog[]>([]);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    priority: "medium",
    status: "pending",
    assigned_to: "" as string,
    assigned_to_multiple: [] as string[],
    due_date: "",
  });
  const [selectAll, setSelectAll] = useState(false);
  const [multiAssignMode, setMultiAssignMode] = useState(false);

  const fetchTasks = async () => {
    try {
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Fetch assignee details
      const tasksWithAssignees = await Promise.all(
        (data || []).map(async (task) => {
          if (task.assigned_to) {
            const { data: profile } = await supabase
              .from("profiles")
              .select("full_name, avatar_url")
              .eq("id", task.assigned_to)
              .single();
            return { ...task, assignee: profile || undefined };
          }
          return task;
        })
      );

      setTasks(tasksWithAssignees);
    } catch (error) {
      console.error("Error fetching tasks:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    // First get employee user IDs from user_roles
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "employee");
    
    const employeeIds = (roleData || []).map(r => r.user_id);
    
    if (employeeIds.length === 0) {
      setEmployees([]);
      return;
    }

    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, avatar_url")
      .eq("is_active", true)
      .in("id", employeeIds)
      .order("full_name", { ascending: true });
    setEmployees(data || []);
  };

  const fetchProofsForTask = async (taskId: string, assignedTo: string | null) => {
    setLoadingProofs(true);
    try {
      const { data: proofs } = await supabase
        .from("task_proofs")
        .select("*")
        .eq("task_id", taskId)
        .order("created_at", { ascending: false });

      if (proofs && proofs.length > 0) {
        const enriched = await Promise.all(proofs.map(async (proof) => {
          const { data: profile } = await supabase
            .from("profiles")
            .select("full_name, avatar_url")
            .eq("id", proof.employee_id)
            .single();
          return { ...proof, employee: profile || undefined };
        }));
        setTaskProofs(enriched);
      } else {
        setTaskProofs([]);
      }

      // Fetch GPS logs for this employee's recent activity
      if (assignedTo) {
        const { data: gps } = await supabase
          .from("gps_logs")
          .select("latitude, longitude, event_type, recorded_at")
          .eq("user_id", assignedTo)
          .order("recorded_at", { ascending: false })
          .limit(10);
        setTaskGpsLogs(gps || []);
      } else {
        setTaskGpsLogs([]);
      }
    } finally {
      setLoadingProofs(false);
    }
  };

  const handleReviewProof = async (proofId: string, status: "approved" | "declined") => {
    if (status === "declined" && !proofNote.trim()) {
      toast({ title: "Note required", description: "Please provide a reason for declining", variant: "destructive" });
      return;
    }
    setReviewingProof(true);
    try {
      const { error } = await supabase
        .from("task_proofs")
        .update({ status, admin_note: proofNote || null, reviewed_by: user?.id, reviewed_at: new Date().toISOString() })
        .eq("id", proofId);

      if (error) throw error;

      // Notify the employee
      const proof = taskProofs.find(p => p.id === proofId);
      if (proof) {
        await supabase.from("notifications").insert({
          user_id: proof.employee_id,
          business_id: businessId,
          title: status === "approved" ? "Proof Approved ✓" : "Proof Declined",
          message: status === "approved"
            ? `Your proof of work for **${selectedTask?.title}** has been approved!`
            : `Your proof of work for **${selectedTask?.title}** was declined. Note: ${proofNote}`,
          type: status === "approved" ? "task" : "warning",
          related_type: "task",
          related_id: selectedTask?.id,
        });
      }

      toast({ title: status === "approved" ? "Proof approved!" : "Proof declined", description: `The employee has been notified.` });
      setProofNote("");
      if (selectedTask) fetchProofsForTask(selectedTask.id, selectedTask.assigned_to);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setReviewingProof(false);
    }
  };

  useEffect(() => {
    fetchTasks();
    fetchEmployees();
  }, []);

  useEffect(() => {
    if (selectedTask && isDetailOpen) {
      fetchProofsForTask(selectedTask.id, selectedTask.assigned_to);
    }
  }, [selectedTask, isDetailOpen]);

  const handleCreateTask = async () => {
    if (!formData.title.trim()) {
      toast({ title: "Error", description: "Task title is required", variant: "destructive" });
      return;
    }

    setFormLoading(true);
    try {
      const attachmentUrls = attachments.map(a => a.url);
      
      // Determine which employees to assign to
      const assignees = multiAssignMode 
        ? formData.assigned_to_multiple 
        : formData.assigned_to ? [formData.assigned_to] : [];

      if (assignees.length === 0) {
        // Create single unassigned task
        await supabase.from("tasks").insert({
          title: formData.title,
          description: formData.description || null,
          priority: formData.priority,
          status: formData.status,
          assigned_to: null,
          assigned_by: user?.id,
          due_date: formData.due_date || null,
          attachment_urls: attachmentUrls.length > 0 ? attachmentUrls : null,
        });
      } else {
        // Create one task per assignee
        const taskRows = assignees.map(empId => ({
          title: formData.title,
          description: formData.description || null,
          priority: formData.priority,
          status: formData.status,
          assigned_to: empId,
          assigned_by: user?.id,
          due_date: formData.due_date || null,
          attachment_urls: attachmentUrls.length > 0 ? attachmentUrls : null,
        }));
        
        const { data: insertedTasks, error } = await supabase.from("tasks").insert(taskRows).select();
        if (error) throw error;

        // Create notifications for each employee
        if (insertedTasks) {
          const notifications = insertedTasks.map(task => ({
            user_id: task.assigned_to!,
            business_id: businessId,
            title: "New Task Assigned",
            message: `You have been assigned a new task: **${formData.title}**`,
            type: "task",
            related_type: "task",
            related_id: task.id,
          }));
          await supabase.from("notifications").insert(notifications);
        }
      }

      toast({ title: "Task created", description: assignees.length > 1 ? `Task assigned to ${assignees.length} employees.` : "The task has been created successfully." });
      setIsCreateOpen(false);
      resetForm();
      fetchTasks();
    } catch (error: any) {
      toast({ title: "Error", description: error.message || "Failed to create task", variant: "destructive" });
    } finally {
      setFormLoading(false);
    }
  };

  const handleUpdateTask = async () => {
    if (!selectedTask) return;

    setFormLoading(true);

    try {
      const attachmentUrls = attachments.map(a => a.url);
      
      const updateData: any = {
        title: formData.title,
        description: formData.description || null,
        priority: formData.priority,
        status: formData.status,
        assigned_to: formData.assigned_to || null,
        due_date: formData.due_date || null,
        attachment_urls: attachmentUrls.length > 0 ? attachmentUrls : null,
      };

      if (formData.status === "completed") {
        updateData.completed_at = new Date().toISOString();
      }

      const { error } = await supabase
        .from("tasks")
        .update(updateData)
        .eq("id", selectedTask.id);

      if (error) throw error;

      // Notify assignee of update
      if (formData.assigned_to) {
        await supabase.from("notifications").insert({
          user_id: formData.assigned_to,
          business_id: businessId,
          title: "Task Updated",
          message: `Task **${formData.title}** has been updated.`,
          type: "info",
          related_type: "task",
          related_id: selectedTask.id,
        });
      }

      toast({
        title: "Task updated",
        description: "The task has been updated successfully.",
      });

      setIsEditOpen(false);
      setSelectedTask(null);
      resetForm();
      fetchTasks();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update task",
        variant: "destructive",
      });
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      const { error } = await supabase.from("tasks").delete().eq("id", taskId);
      if (error) throw error;

      toast({
        title: "Task deleted",
        description: "The task has been deleted.",
      });

      fetchTasks();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete task",
        variant: "destructive",
      });
    }
  };

  const resetForm = () => {
    setFormData({
      title: "",
      description: "",
      priority: "medium",
      status: "pending",
      assigned_to: "",
      assigned_to_multiple: [],
      due_date: "",
    });
    setAttachments([]);
    setSelectAll(false);
    setMultiAssignMode(false);
  };

  const openEditDialog = (task: Task) => {
    setSelectedTask(task);
    setFormData({
      title: task.title,
      description: task.description || "",
      priority: task.priority,
      status: task.status,
      assigned_to: task.assigned_to || "",
      assigned_to_multiple: [],
      due_date: task.due_date?.split("T")[0] || "",
    });
    // Convert attachment URLs back to file objects
    const existingAttachments = (task.attachment_urls || []).map(url => ({
      name: url.split('/').pop() || 'attachment',
      url,
      type: url.includes('.pdf') ? 'application/pdf' : 
            url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? 'image/*' : 'application/octet-stream'
    }));
    setAttachments(existingAttachments);
    setIsEditOpen(true);
  };

  const openDetailSheet = (task: Task) => {
    setSelectedTask(task);
    setIsDetailOpen(true);
  };

  const getFileIcon = (url: string) => {
    if (url.match(/\.(jpg|jpeg|png|gif|webp)$/i)) return Image;
    if (url.includes('.pdf')) return FileText;
    return File;
  };

  const filteredTasks = tasks.filter((task) => {
    const matchesSearch =
      task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      task.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || task.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const TaskFormContent = () => (
    <ScrollArea className="max-h-[60vh]">
      <div className="space-y-4 py-4 pr-4">
        <div className="space-y-2">
          <Label htmlFor="title">Title *</Label>
          <Input
            id="title"
            placeholder="Task title"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label>Description</Label>
          <RichTextEditor
            value={formData.description}
            onChange={(value) => setFormData({ ...formData, description: value })}
            placeholder="Task details with formatting..."
            rows={5}
          />
          <p className="text-xs text-muted-foreground">
            Use the toolbar for bold, italic, headers, images, and more
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Priority</Label>
            <Select
              value={formData.priority}
              onValueChange={(value) => setFormData({ ...formData, priority: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="urgent">Urgent</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <Select
              value={formData.status}
              onValueChange={(value) => setFormData({ ...formData, status: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Assign To</Label>
            {!isEditOpen && (
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <Checkbox
                  checked={multiAssignMode}
                  onCheckedChange={(checked) => {
                    setMultiAssignMode(!!checked);
                    if (!checked) {
                      setSelectAll(false);
                      setFormData(prev => ({ ...prev, assigned_to_multiple: [] }));
                    }
                  }}
                />
                Multi-assign
              </label>
            )}
          </div>

          {multiAssignMode && !isEditOpen ? (
            <div className="space-y-2 rounded-lg border border-input p-3">
              <label className="flex items-center gap-2 text-sm font-medium cursor-pointer border-b pb-2 mb-2">
                <Checkbox
                  checked={selectAll}
                  onCheckedChange={(checked) => {
                    setSelectAll(!!checked);
                    setFormData(prev => ({
                      ...prev,
                      assigned_to_multiple: checked ? employees.map(e => e.id) : [],
                    }));
                  }}
                />
                Select All Employees ({employees.length})
              </label>
              <ScrollArea className="max-h-40">
                <div className="space-y-1.5">
                  {employees.map((emp) => (
                    <label key={emp.id} className="flex items-center gap-2 text-sm cursor-pointer p-1 rounded hover:bg-muted">
                      <Checkbox
                        checked={formData.assigned_to_multiple.includes(emp.id)}
                        onCheckedChange={(checked) => {
                          setFormData(prev => {
                            const newList = checked
                              ? [...prev.assigned_to_multiple, emp.id]
                              : prev.assigned_to_multiple.filter(id => id !== emp.id);
                            setSelectAll(newList.length === employees.length);
                            return { ...prev, assigned_to_multiple: newList };
                          });
                        }}
                      />
                      <Avatar size="sm" src={emp.avatar_url} fallback={emp.full_name} />
                      <span>{emp.full_name}</span>
                    </label>
                  ))}
                </div>
              </ScrollArea>
              {formData.assigned_to_multiple.length > 0 && (
                <p className="text-xs text-muted-foreground pt-1">{formData.assigned_to_multiple.length} selected</p>
              )}
            </div>
          ) : (
            <Select
              value={formData.assigned_to}
              onValueChange={(value) => setFormData({ ...formData, assigned_to: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select employee" />
              </SelectTrigger>
              <SelectContent>
                {employees.map((emp) => (
                  <SelectItem key={emp.id} value={emp.id}>
                    <div className="flex items-center gap-2">
                      <Avatar size="sm" src={emp.avatar_url} fallback={emp.full_name} />
                      <span>{emp.full_name}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="due_date">Due Date</Label>
          <Input
            id="due_date"
            type="date"
            value={formData.due_date}
            onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label>Attachments</Label>
          <FileUploader
            bucket="task-attachments"
            files={attachments}
            onChange={setAttachments}
            maxFiles={5}
            maxSizeMB={10}
            accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
          />
        </div>
      </div>
    </ScrollArea>
  );

  return (
    <AdminLayout>
      <div className="space-y-6 animate-fade-in">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Tasks</h1>
            <p className="text-muted-foreground mt-1">
              Manage and assign tasks to your team
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => {
                const data = filteredTasks.map((t) => ({
                  title: t.title,
                  assignee: t.assignee?.full_name || "Unassigned",
                  status: t.status,
                  priority: t.priority,
                  due_date: t.due_date ? format(new Date(t.due_date), "yyyy-MM-dd") : "N/A",
                  created: format(new Date(t.created_at), "yyyy-MM-dd"),
                }));
                exportToExcel(data, [
                  { header: "Title", key: "title" },
                  { header: "Assignee", key: "assignee" },
                  { header: "Status", key: "status" },
                  { header: "Priority", key: "priority" },
                  { header: "Due Date", key: "due_date" },
                  { header: "Created", key: "created" },
                ], "tasks_export");
              }}
              disabled={filteredTasks.length === 0}
            >
              <FileSpreadsheet className="h-4 w-4 mr-2" />
              Export
            </Button>

          <Dialog open={isCreateOpen} onOpenChange={(open) => {
            setIsCreateOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button className="gradient-primary">
                <Plus className="h-4 w-4 mr-2" />
                Create Task
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Create New Task</DialogTitle>
                <DialogDescription>
                  Add a new task with rich content and attachments
                </DialogDescription>
              </DialogHeader>
              <TaskFormContent />
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleCreateTask} disabled={formLoading}>
                  {formLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Create Task"
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Tasks List */}
        {loading ? (
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="rounded-2xl bg-card p-6 animate-pulse">
                <div className="flex items-center gap-4">
                  <div className="h-4 bg-muted rounded w-1/3" />
                  <div className="h-4 bg-muted rounded w-1/4" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground">No tasks found</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredTasks.map((task) => (
              <div
                key={task.id}
                className="rounded-2xl bg-card p-6 shadow-card transition-all duration-200 hover:shadow-lg cursor-pointer"
                onClick={() => openDetailSheet(task)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="font-semibold text-lg">{task.title}</h3>
                      <PriorityBadge priority={task.priority} />
                      <StatusBadge status={task.status} />
                      {task.attachment_urls && task.attachment_urls.length > 0 && (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground bg-muted px-2 py-1 rounded-full">
                          <Paperclip className="h-3 w-3" />
                          {task.attachment_urls.length}
                        </span>
                      )}
                    </div>
                    {task.description && (
                      <p className="text-muted-foreground text-sm mb-3 line-clamp-2">
                        {task.description.replace(/\*\*/g, '').replace(/\*/g, '').replace(/#+\s/g, '')}
                      </p>
                    )}
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      {task.assignee && (
                        <div className="flex items-center gap-2">
                          <Avatar
                            size="sm"
                            src={task.assignee.avatar_url}
                            fallback={task.assignee.full_name}
                          />
                          <span>{task.assignee.full_name}</span>
                        </div>
                      )}
                      {task.due_date && !isNaN(new Date(task.due_date).getTime()) && (
                        <div className="flex items-center gap-1">
                          <Calendar className="h-4 w-4" />
                          <span>{format(new Date(task.due_date), "MMM d, yyyy")}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="icon">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); openDetailSheet(task); }}>
                        <Eye className="h-4 w-4 mr-2" />
                        View Details
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); openEditDialog(task); }}>
                        <Pencil className="h-4 w-4 mr-2" />
                        Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => { e.stopPropagation(); handleDeleteTask(task.id); }}
                        className="text-destructive"
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Edit Dialog */}
        <Dialog open={isEditOpen} onOpenChange={(open) => {
          setIsEditOpen(open);
          if (!open) {
            setSelectedTask(null);
            resetForm();
          }
        }}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Edit Task</DialogTitle>
              <DialogDescription>Update task details and attachments</DialogDescription>
            </DialogHeader>
            <TaskFormContent />
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleUpdateTask} disabled={formLoading}>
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

        {/* Task Detail Sheet */}
        <Sheet open={isDetailOpen} onOpenChange={(open) => { setIsDetailOpen(open); if (!open) { setTaskProofs([]); setTaskGpsLogs([]); setProofNote(""); } }}>
          <SheetContent className="sm:max-w-lg">
            {selectedTask && (
              <>
                <SheetHeader>
                  <div className="flex items-center gap-2 mb-2">
                    <PriorityBadge priority={selectedTask.priority} />
                    <StatusBadge status={selectedTask.status} />
                  </div>
                  <SheetTitle className="text-xl">{selectedTask.title}</SheetTitle>
                  <SheetDescription>
                    Created {!isNaN(new Date(selectedTask.created_at).getTime()) ? format(new Date(selectedTask.created_at), "MMM d, yyyy") : "Unknown"}
                  </SheetDescription>
                </SheetHeader>

                <ScrollArea className="h-[calc(100vh-200px)] mt-6">
                  <div className="space-y-6 pr-4">
                    {/* Description */}
                    {selectedTask.description && (
                      <div>
                        <h4 className="font-medium mb-2">Description</h4>
                        <div className="rounded-lg bg-muted p-4">
                          <MarkdownRenderer content={selectedTask.description} />
                        </div>
                      </div>
                    )}

                    {/* Assignee */}
                    {selectedTask.assignee && (
                      <div>
                        <h4 className="font-medium mb-2">Assigned To</h4>
                        <div className="flex items-center gap-3 p-3 rounded-lg bg-muted">
                          <Avatar
                            src={selectedTask.assignee.avatar_url}
                            fallback={selectedTask.assignee.full_name}
                          />
                          <span>{selectedTask.assignee.full_name}</span>
                        </div>
                      </div>
                    )}

                    {/* Due Date */}
                    {selectedTask.due_date && (
                      <div>
                        <h4 className="font-medium mb-2">Due Date</h4>
                        <div className="flex items-center gap-2 p-3 rounded-lg bg-muted">
                          <Calendar className="h-5 w-5 text-primary" />
                          <span>{!isNaN(new Date(selectedTask.due_date).getTime()) ? format(new Date(selectedTask.due_date), "MMMM d, yyyy") : "Invalid date"}</span>
                        </div>
                      </div>
                    )}

                    {/* Attachments */}
                    {selectedTask.attachment_urls && selectedTask.attachment_urls.length > 0 && (
                      <div>
                        <h4 className="font-medium mb-2">Attachments</h4>
                        <div className="space-y-2">
                          <TaskAttachmentList urls={selectedTask.attachment_urls} />
                        </div>
                      </div>
                    )}

                    {/* GPS Logs */}
                    {taskGpsLogs.length > 0 && (
                      <div>
                        <h4 className="font-medium mb-2 flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-primary" />
                          Employee Location Logs
                        </h4>
                        <div className="space-y-2">
                          {taskGpsLogs.slice(0, 3).map((log, i) => (
                            <a
                              key={i}
                              href={`https://maps.google.com/?q=${log.latitude},${log.longitude}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-muted/80 transition-colors text-sm"
                            >
                              <div className="flex items-center gap-2">
                                <MapPin className="h-3.5 w-3.5 text-primary" />
                                <span className="capitalize">{log.event_type?.replace("_", " ") || "GPS"}</span>
                              </div>
                              <div className="text-right text-muted-foreground">
                                <p>{log.latitude.toFixed(5)}, {log.longitude.toFixed(5)}</p>
                                <p className="text-xs">{format(new Date(log.recorded_at), "MMM d, h:mm a")}</p>
                              </div>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Proof of Work Section */}
                    <div>
                      <h4 className="font-medium mb-2 flex items-center gap-2">
                        <Upload className="h-4 w-4 text-primary" />
                        Proof of Work
                      </h4>
                      {loadingProofs ? (
                        <div className="p-4 rounded-lg bg-muted animate-pulse h-16" />
                      ) : taskProofs.length === 0 ? (
                        <p className="text-sm text-muted-foreground p-3 rounded-lg bg-muted">No proof submitted yet.</p>
                      ) : (
                        <div className="space-y-4">
                          {taskProofs.map((proof) => (
                            <div key={proof.id} className="rounded-lg border p-4 space-y-3">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  {proof.employee && (
                                    <Avatar size="sm" src={proof.employee.avatar_url} fallback={proof.employee.full_name} />
                                  )}
                                  <span className="text-sm font-medium">{proof.employee?.full_name || "Employee"}</span>
                                </div>
                                <div className="flex items-center gap-1.5 text-sm">
                                  {proof.status === "approved" && <CheckCircle className="h-4 w-4 text-success" />}
                                  {proof.status === "declined" && <XCircle className="h-4 w-4 text-destructive" />}
                                  {proof.status === "pending" && <AlertCircle className="h-4 w-4 text-warning" />}
                                  <span className="capitalize">{proof.status}</span>
                                </div>
                              </div>
                              <p className="text-sm">{proof.description}</p>
                              {proof.attachment_urls && proof.attachment_urls.length > 0 && (
                                <TaskAttachmentList urls={proof.attachment_urls} />
                              )}
                              {proof.admin_note && (
                                <p className="text-xs text-muted-foreground italic">Note: {proof.admin_note}</p>
                              )}
                              <p className="text-xs text-muted-foreground">
                                Submitted {format(new Date(proof.created_at), "MMM d, yyyy h:mm a")}
                              </p>
                              {proof.status === "pending" && (
                                <div className="space-y-2 pt-2 border-t">
                                  <Label className="text-xs">Admin note (required for decline)</Label>
                                  <Textarea
                                    placeholder="Optional note to employee..."
                                    rows={2}
                                    value={proofNote}
                                    onChange={(e) => setProofNote(e.target.value)}
                                    className="text-sm"
                                  />
                                  <div className="flex gap-2">
                                    <Button
                                      size="sm"
                                      className="flex-1 bg-success hover:bg-success/90 text-white"
                                      onClick={() => handleReviewProof(proof.id, "approved")}
                                      disabled={reviewingProof}
                                    >
                                      {reviewingProof ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle className="h-3 w-3 mr-1" />}
                                      Approve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="destructive"
                                      className="flex-1"
                                      onClick={() => handleReviewProof(proof.id, "declined")}
                                      disabled={reviewingProof}
                                    >
                                      {reviewingProof ? <Loader2 className="h-3 w-3 animate-spin" /> : <XCircle className="h-3 w-3 mr-1" />}
                                      Decline
                                    </Button>
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="pt-4 flex gap-2">
                      <Button onClick={() => { setIsDetailOpen(false); openEditDialog(selectedTask); }} className="flex-1">
                        <Pencil className="h-4 w-4 mr-2" />
                        Edit Task
                      </Button>
                    </div>
                  </div>
                </ScrollArea>
              </>
            )}
          </SheetContent>
        </Sheet>
      </div>
    </AdminLayout>
  );
}
