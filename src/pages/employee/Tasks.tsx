import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MobileLayout } from "@/components/layout/MobileLayout";
import { StatusBadge, PriorityBadge } from "@/components/ui/CustomBadge";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { TaskAttachmentList } from "@/components/ui/TaskAttachmentList";
import { FileUploader } from "@/components/ui/FileUploader";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { CheckSquare, Calendar, Loader2, Paperclip, Upload, Clock, CheckCircle, XCircle, AlertCircle } from "lucide-react";
import { format } from "date-fns";

interface Task {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  due_date: string | null;
  created_at: string;
  attachment_urls: string[] | null;
}

interface TaskProof {
  id: string;
  status: string;
  description: string;
  attachment_urls: string[] | null;
  created_at: string;
  admin_note: string | null;
}

interface UploadedFile {
  name: string;
  url: string;
  type: string;
}

export default function EmployeeTasks() {
  const { user, businessId } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [updating, setUpdating] = useState(false);
  const [filter, setFilter] = useState<string>("all");

  // Proof of work state
  const [proofDialogOpen, setProofDialogOpen] = useState(false);
  const [proofDescription, setProofDescription] = useState("");
  const [proofFiles, setProofFiles] = useState<UploadedFile[]>([]);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [taskProof, setTaskProof] = useState<TaskProof | null>(null);
  const [loadingProof, setLoadingProof] = useState(false);

  const fetchTasks = async () => {
    if (!user) return;
    try {
      let query = supabase
        .from("tasks")
        .select("*")
        .eq("assigned_to", user.id)
        .order("created_at", { ascending: false });

      if (filter !== "all") {
        query = query.eq("status", filter);
      }

      const { data, error } = await query;
      if (error) throw error;
      setTasks(data || []);

      const taskId = searchParams.get("taskId");
      if (taskId && data) {
        const targetTask = data.find(t => t.id === taskId);
        if (targetTask) setSelectedTask(targetTask);
      }
    } catch (error) {
      console.error("Error fetching tasks:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchProofForTask = async (taskId: string) => {
    setLoadingProof(true);
    try {
      const { data } = await supabase
        .from("task_proofs")
        .select("*")
        .eq("task_id", taskId)
        .eq("employee_id", user?.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      setTaskProof(data || null);
    } finally {
      setLoadingProof(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [user, filter]);

  useEffect(() => {
    if (selectedTask) {
      fetchProofForTask(selectedTask.id);
    } else {
      setTaskProof(null);
    }
  }, [selectedTask]);

  const handleUpdateStatus = async (taskId: string, newStatus: string) => {
    // If marking complete, open proof dialog instead
    if (newStatus === "completed") {
      setProofDialogOpen(true);
      return;
    }

    setUpdating(true);
    try {
      const { error } = await supabase
        .from("tasks")
        .update({ status: newStatus })
        .eq("id", taskId);

      if (error) throw error;

      // Notify admins via email
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user!.id)
        .single();

      await supabase.functions.invoke("send-admin-notification", {
        body: {
          event_type: "task_status_changed",
          business_id: businessId,
          data: {
            task_title: selectedTask?.title,
            new_status: newStatus,
            employee_name: profile?.full_name || "Employee",
          },
        },
      });

      toast({ title: "Task updated", description: `Status changed to ${newStatus.replace("_", " ")}` });
      setSelectedTask(null);
      fetchTasks();
    } catch (error: any) {
      toast({ title: "Error", description: error.message || "Failed to update task", variant: "destructive" });
    } finally {
      setUpdating(false);
    }
  };

  const handleSubmitProof = async () => {
    if (!selectedTask || !user) return;
    if (!proofDescription.trim()) {
      toast({ title: "Error", description: "Please provide a description of your work", variant: "destructive" });
      return;
    }

    setSubmittingProof(true);
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .single();

      const attachmentUrls = proofFiles.map(f => f.url);

      const { error } = await supabase.from("task_proofs").insert({
        task_id: selectedTask.id,
        employee_id: user.id,
        business_id: businessId,
        description: proofDescription,
        attachment_urls: attachmentUrls.length > 0 ? attachmentUrls : [],
        status: "pending",
      });

      if (error) throw error;

      // Update task status to pending review
      await supabase.from("tasks").update({ status: "completed" }).eq("id", selectedTask.id);

      // Create in-app notification for admins
      const { data: adminProfiles } = await supabase.rpc("list_business_admin_profiles");
      if (adminProfiles && adminProfiles.length > 0) {
        const notifications = adminProfiles.map((admin: any) => ({
          user_id: admin.id,
          business_id: businessId,
          title: "Proof of Work Submitted",
          message: `**${profile?.full_name || "Employee"}** submitted proof of work for task: **${selectedTask.title}**`,
          type: "task",
          related_type: "task",
          related_id: selectedTask.id,
        }));
        await supabase.from("notifications").insert(notifications);
      }

      // Email notification to admins
      await supabase.functions.invoke("send-admin-notification", {
        body: {
          event_type: "task_proof_submitted",
          business_id: businessId,
          data: {
            task_title: selectedTask.title,
            employee_name: profile?.full_name || "Employee",
            proof_description: proofDescription,
          },
        },
      });

      toast({ title: "Proof submitted!", description: "Your proof of work has been sent to admin for review." });
      setProofDialogOpen(false);
      setProofDescription("");
      setProofFiles([]);
      setSelectedTask(null);
      fetchTasks();
    } catch (error: any) {
      toast({ title: "Error", description: error.message || "Failed to submit proof", variant: "destructive" });
    } finally {
      setSubmittingProof(false);
    }
  };

  const getProofStatusIcon = (status: string) => {
    if (status === "approved") return <CheckCircle className="h-4 w-4 text-success" />;
    if (status === "declined") return <XCircle className="h-4 w-4 text-destructive" />;
    return <AlertCircle className="h-4 w-4 text-warning" />;
  };

  const getProofStatusLabel = (status: string) => {
    if (status === "approved") return "Approved";
    if (status === "declined") return "Declined";
    return "Pending Review";
  };

  return (
    <MobileLayout title="My Tasks">
      <div className="space-y-4 animate-fade-in">
        {/* Filter */}
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger>
            <SelectValue placeholder="Filter tasks" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Tasks</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>

        {/* Tasks List */}
        {loading ? (
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="rounded-xl bg-card p-4 animate-pulse">
                <div className="h-4 bg-muted rounded w-3/4 mb-2" />
                <div className="h-3 bg-muted rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : tasks.length === 0 ? (
          <div className="rounded-xl bg-card p-8 text-center">
            <CheckSquare className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No tasks found</p>
          </div>
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => (
              <button
                key={task.id}
                onClick={() => setSelectedTask(task)}
                className="w-full text-left rounded-xl bg-card p-4 shadow-card hover:shadow-lg transition-all"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <p className="font-medium flex-1">{task.title}</p>
                  <PriorityBadge priority={task.priority} />
                </div>
                {task.description && (
                  <p className="text-sm text-muted-foreground line-clamp-2 mb-2">
                    {task.description.replace(/\*\*/g, '').replace(/\*/g, '').replace(/#+\s/g, '')}
                  </p>
                )}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={task.status} />
                    {task.attachment_urls && task.attachment_urls.length > 0 && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Paperclip className="h-3 w-3" />
                        {task.attachment_urls.length}
                      </span>
                    )}
                  </div>
                  {task.due_date && (
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {format(new Date(task.due_date), "MMM d")}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Task Detail Sheet */}
        <Sheet open={!!selectedTask} onOpenChange={() => setSelectedTask(null)}>
          <SheetContent side="bottom" className="h-[90vh] rounded-t-3xl">
            {selectedTask && (
              <>
                <SheetHeader className="text-left">
                  <div className="flex items-center gap-2 mb-2">
                    <PriorityBadge priority={selectedTask.priority} />
                    <StatusBadge status={selectedTask.status} />
                  </div>
                  <SheetTitle className="text-xl">{selectedTask.title}</SheetTitle>
                  <SheetDescription>
                    Created {format(new Date(selectedTask.created_at), "MMMM d, yyyy")}
                  </SheetDescription>
                </SheetHeader>

                <ScrollArea className="h-[calc(90vh-200px)] mt-4">
                  <div className="space-y-4 pr-4">
                    {/* Description */}
                    {selectedTask.description && (
                      <div className="rounded-xl bg-muted p-4">
                        <MarkdownRenderer content={selectedTask.description} />
                      </div>
                    )}

                    {/* Due Date */}
                    {selectedTask.due_date && (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-muted">
                        <Calendar className="h-5 w-5 text-primary" />
                        <div>
                          <p className="text-sm text-muted-foreground">Due Date</p>
                          <p className="font-medium">
                            {format(new Date(selectedTask.due_date), "MMMM d, yyyy")}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Attachments */}
                    {selectedTask.attachment_urls && selectedTask.attachment_urls.length > 0 && (
                      <div>
                        <h4 className="font-medium mb-2">Attachments</h4>
                        <TaskAttachmentList urls={selectedTask.attachment_urls} />
                      </div>
                    )}

                    {/* Proof of Work Section */}
                    {loadingProof ? (
                      <div className="p-4 rounded-xl bg-muted animate-pulse h-20" />
                    ) : taskProof ? (
                      <div className="rounded-xl border p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="font-medium flex items-center gap-2">
                            <Upload className="h-4 w-4" />
                            Proof of Work
                          </h4>
                          <div className="flex items-center gap-1.5 text-sm">
                            {getProofStatusIcon(taskProof.status)}
                            <span>{getProofStatusLabel(taskProof.status)}</span>
                          </div>
                        </div>
                        <p className="text-sm text-muted-foreground">{taskProof.description}</p>
                        {taskProof.attachment_urls && taskProof.attachment_urls.length > 0 && (
                          <TaskAttachmentList urls={taskProof.attachment_urls} />
                        )}
                        {taskProof.admin_note && (
                          <div className={`p-3 rounded-lg text-sm ${taskProof.status === "approved" ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                            <strong>Admin note:</strong> {taskProof.admin_note}
                          </div>
                        )}
                        {taskProof.status === "declined" && (
                          <Button
                            onClick={() => setProofDialogOpen(true)}
                            variant="outline"
                            size="sm"
                            className="w-full"
                          >
                            <Upload className="h-4 w-4 mr-2" />
                            Resubmit Proof
                          </Button>
                        )}
                        <p className="text-xs text-muted-foreground">
                          Submitted {format(new Date(taskProof.created_at), "MMM d, yyyy h:mm a")}
                        </p>
                      </div>
                    ) : null}

                    {/* Update Status */}
                    {selectedTask.status !== "completed" && (
                      <div className="pt-4 space-y-3">
                        <p className="font-medium">Update Status</p>
                        <div className="grid grid-cols-2 gap-3">
                          {selectedTask.status !== "pending" && (
                            <Button
                              variant="outline"
                              onClick={() => handleUpdateStatus(selectedTask.id, "pending")}
                              disabled={updating}
                            >
                              {updating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Pending"}
                            </Button>
                          )}
                          {selectedTask.status !== "in_progress" && (
                            <Button
                              variant="outline"
                              onClick={() => handleUpdateStatus(selectedTask.id, "in_progress")}
                              disabled={updating}
                            >
                              {updating ? <Loader2 className="h-4 w-4 animate-spin" /> : "In Progress"}
                            </Button>
                          )}
                          <Button
                            className="gradient-primary col-span-2"
                            onClick={() => handleUpdateStatus(selectedTask.id, "completed")}
                            disabled={updating || !!taskProof}
                          >
                            {updating ? (
                              <Loader2 className="h-4 w-4 animate-spin mr-2" />
                            ) : (
                              <CheckSquare className="h-4 w-4 mr-2" />
                            )}
                            {taskProof ? "Proof Already Submitted" : "Submit Proof & Complete"}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </>
            )}
          </SheetContent>
        </Sheet>

        {/* Proof of Work Dialog */}
        <Dialog open={proofDialogOpen} onOpenChange={setProofDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Submit Proof of Work</DialogTitle>
              <DialogDescription>
                Describe what you did and optionally upload supporting files (photos, documents, etc.)
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="proof-desc">Work Description *</Label>
                <Textarea
                  id="proof-desc"
                  placeholder="Describe the work you completed..."
                  rows={4}
                  value={proofDescription}
                  onChange={(e) => setProofDescription(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Supporting Files (optional)</Label>
                <FileUploader
                  bucket="task-attachments"
                  files={proofFiles}
                  onChange={setProofFiles}
                  maxFiles={5}
                  maxSizeMB={10}
                  accept="image/*,.pdf,.doc,.docx"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setProofDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleSubmitProof}
                disabled={submittingProof || !proofDescription.trim()}
                className="gradient-primary"
              >
                {submittingProof ? (
                  <><Loader2 className="h-4 w-4 animate-spin mr-2" />Submitting...</>
                ) : (
                  <><Upload className="h-4 w-4 mr-2" />Submit Proof</>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MobileLayout>
  );
}
