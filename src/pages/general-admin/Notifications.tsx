/**
 * General Admin Notifications Page
 * Send notifications to business admins.
 */
import { useEffect, useState, useRef } from "react";
import { SignedLink } from "@/components/ui/SignedStorage";
import { GeneralAdminLayout } from "@/components/layout/GeneralAdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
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
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Bell, Loader2, Send, Paperclip, X, FileText } from "lucide-react";
import { format } from "date-fns";

interface AdminProfile {
  id: string;
  full_name: string;
}

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  created_at: string;
  user_id: string;
  attachment_url: string | null;
  user?: { full_name: string };
}

export default function GeneralAdminNotifications() {
  const { toast } = useToast();
  const [admins, setAdmins] = useState<AdminProfile[]>([]);
  const [history, setHistory] = useState<Notification[]>([]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedAdmins, setSelectedAdmins] = useState<string[]>([]);
  const [selectAll, setSelectAll] = useState(false);

  const [formData, setFormData] = useState({
    title: "",
    message: "",
    type: "info",
  });

  const fetchData = async () => {
    // Fetch business admin profiles
    const { data: adminData } = await supabase.rpc("list_platform_business_admin_profiles");
    setAdmins((adminData || []).map((p) => ({ id: p.id, full_name: p.full_name })));

    // Fetch notifications sent to admins (general admin can see all via RLS)
    // We fetch notifications that were sent by the platform (no business_id)
    const { data: historyData } = await supabase
      .from("notifications")
      .select("*")
      .is("business_id", null)
      .order("created_at", { ascending: false })
      .limit(50);

    if (historyData) {
      const adminIds = (adminData || []).map((a) => a.id);
      const relevantNotifs = historyData.filter((n) => adminIds.includes(n.user_id));
      
      const historyWithUsers = await Promise.all(
        relevantNotifs.map(async (notif) => {
          const admin = (adminData || []).find((a) => a.id === notif.user_id);
          return { ...notif, user: admin ? { full_name: admin.full_name } : undefined };
        })
      );
      setHistory(historyWithUsers);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSelectAll = (checked: boolean) => {
    setSelectAll(checked);
    setSelectedAdmins(checked ? admins.map((a) => a.id) : []);
  };

  const handleAdminToggle = (adminId: string) => {
    setSelectedAdmins((prev) =>
      prev.includes(adminId) ? prev.filter((id) => id !== adminId) : [...prev, adminId]
    );
    setSelectAll(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast({ title: "File too large", description: "Maximum file size is 10MB", variant: "destructive" });
        return;
      }
      setAttachmentFile(file);
    }
  };

  const handleSendNotification = async () => {
    if (selectedAdmins.length === 0) {
      toast({ title: "Error", description: "Please select at least one recipient", variant: "destructive" });
      return;
    }
    if (!formData.title || !formData.message) {
      toast({ title: "Error", description: "Please fill in all required fields", variant: "destructive" });
      return;
    }

    setFormLoading(true);
    try {
      let attachmentUrl = null;
      if (attachmentFile) {
        setUploadingAttachment(true);
        const fileName = `${Date.now()}-${attachmentFile.name}`;
        const { error: uploadError } = await supabase.storage.from("attachments").upload(fileName, attachmentFile);
        if (uploadError) throw uploadError;
        const { data } = await supabase.storage.from("attachments").createSignedUrl(fileName, 86400);
        attachmentUrl = data?.signedUrl || null;
        setUploadingAttachment(false);
      }

      // Insert notifications without business_id (platform-level)
      const notifications = selectedAdmins.map((adminId) => ({
        user_id: adminId,
        title: formData.title,
        message: formData.message,
        type: formData.type,
        attachment_url: attachmentUrl,
        business_id: null,
      }));

      const { error } = await supabase.from("notifications").insert(notifications);
      if (error) throw error;

      toast({
        title: "Notifications sent",
        description: `Sent to ${selectedAdmins.length} admin(s) successfully.`,
      });

      setIsCreateOpen(false);
      setFormData({ title: "", message: "", type: "info" });
      setSelectedAdmins([]);
      setSelectAll(false);
      setAttachmentFile(null);
      fetchData();
    } catch (error: any) {
      toast({ title: "Error", description: error.message || "Failed to send notifications", variant: "destructive" });
    } finally {
      setFormLoading(false);
      setUploadingAttachment(false);
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "success": return "bg-success/10 text-success";
      case "warning": return "bg-warning/10 text-warning";
      case "error": return "bg-destructive/10 text-destructive";
      default: return "bg-primary/10 text-primary";
    }
  };

  return (
    <GeneralAdminLayout>
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Notifications</h1>
            <p className="text-muted-foreground mt-1">Send notifications to business administrators</p>
          </div>

          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button className="gradient-primary">
                <Send className="h-4 w-4 mr-2" />
                Send Notification
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
              <DialogHeader>
                <DialogTitle>Send Notification</DialogTitle>
                <DialogDescription>Send a notification to one or more business admins</DialogDescription>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto space-y-4 py-4">
                {/* Recipients */}
                <div className="space-y-2">
                  <Label>Recipients</Label>
                  <div className="rounded-lg border p-3 max-h-40 overflow-y-auto">
                    <div className="flex items-center space-x-2 pb-2 border-b mb-2">
                      <Checkbox id="select-all" checked={selectAll} onCheckedChange={handleSelectAll} />
                      <label htmlFor="select-all" className="text-sm font-medium">Select All Admins</label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {admins.map((admin) => (
                        <div key={admin.id} className="flex items-center space-x-2">
                          <Checkbox
                            id={admin.id}
                            checked={selectedAdmins.includes(admin.id)}
                            onCheckedChange={() => handleAdminToggle(admin.id)}
                          />
                          <label htmlFor={admin.id} className="text-sm">{admin.full_name}</label>
                        </div>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">{selectedAdmins.length} recipient(s) selected</p>
                </div>

                {/* Type */}
                <div className="space-y-2">
                  <Label>Type</Label>
                  <Select value={formData.type} onValueChange={(value) => setFormData({ ...formData, type: value })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="info">Info</SelectItem>
                      <SelectItem value="success">Success</SelectItem>
                      <SelectItem value="warning">Warning</SelectItem>
                      <SelectItem value="error">Error</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Title */}
                <div className="space-y-2">
                  <Label htmlFor="title">Title</Label>
                  <Input
                    id="title"
                    placeholder="Notification title"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  />
                </div>

                {/* Message */}
                <div className="space-y-2">
                  <Label>Message</Label>
                  <RichTextEditor
                    value={formData.message}
                    onChange={(value) => setFormData({ ...formData, message: value })}
                    placeholder="Write your notification message..."
                    rows={6}
                  />
                </div>

                {/* Attachment */}
                <div className="space-y-2">
                  <Label>Attachment (Optional)</Label>
                  <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileSelect} />
                  {attachmentFile ? (
                    <div className="flex items-center gap-2 p-3 rounded-lg bg-muted">
                      <FileText className="h-5 w-5 text-primary" />
                      <span className="flex-1 text-sm truncate">{attachmentFile.name}</span>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setAttachmentFile(null)}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <Button type="button" variant="outline" className="w-full" onClick={() => fileInputRef.current?.click()}>
                      <Paperclip className="h-4 w-4 mr-2" />
                      Add Attachment
                    </Button>
                  )}
                  <p className="text-xs text-muted-foreground">Max file size: 10MB</p>
                </div>
              </div>

              <DialogFooter className="border-t pt-4">
                <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
                <Button onClick={handleSendNotification} disabled={formLoading}>
                  {formLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {uploadingAttachment ? "Uploading..." : "Sending..."}
                    </>
                  ) : (
                    <>
                      <Send className="mr-2 h-4 w-4" />
                      Send ({selectedAdmins.length})
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Notification History */}
        <div className="rounded-2xl bg-card p-6 shadow-card">
          <h2 className="text-lg font-semibold mb-4">Notification History</h2>
          {history.length === 0 ? (
            <div className="text-center py-12">
              <Bell className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No notifications sent yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {history.map((notif) => (
                <div key={notif.id} className="flex items-start gap-4 p-4 rounded-xl bg-muted/50 hover:bg-muted transition-colors">
                  <div className={`h-10 w-10 rounded-full flex items-center justify-center ${getTypeColor(notif.type)}`}>
                    <Bell className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-medium">{notif.title}</h4>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${getTypeColor(notif.type)}`}>{notif.type}</span>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{notif.message}</p>
                    <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                      <span>To: {notif.user?.full_name || "Unknown"}</span>
                      <span>•</span>
                      <span>{format(new Date(notif.created_at), "MMM d, h:mm a")}</span>
                      {notif.attachment_url && (
                        <>
                          <span>•</span>
                          <SignedLink href={notif.attachment_url} className="text-primary hover:underline flex items-center gap-1">
                            <Paperclip className="h-3 w-3" />
                            Attachment
                          </SignedLink>
                        </>
                      )}
                    </div>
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
