/**
 * ChatPanel — Reusable real-time chat component (v3)
 * 
 * Features: reply-to, reactions (long-press/right-click), group editing, attachments, voice notes.
 */
import { useEffect, useState, useRef, useCallback } from "react";
import { SignedImage, SignedLink, SignedAudio } from "@/components/ui/SignedStorage";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Avatar } from "@/components/ui/CustomAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { Send, MessageSquare, ArrowLeft, Loader2, Plus, Users, Paperclip, Mic, Square, FileText, Image as ImageIcon, X, Reply, Smile, Pencil } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface Conversation {
  id: string;
  participant_1: string;
  participant_2: string;
  last_message_at: string;
  title: string | null;
  conversation_type: string;
  business_id: string | null;
  created_by: string | null;
  avatar_url: string | null;
  members: { user_id: string; full_name: string; avatar_url: string | null }[];
  unread_count: number;
  last_message?: string;
}

interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  message: string;
  created_at: string;
  sender_name?: string;
  attachment_url?: string | null;
  attachment_type?: string | null;
  reply_to_id?: string | null;
}

interface Reaction {
  id: string;
  message_id: string;
  user_id: string;
  emoji: string;
}

interface ChatPanelProps {
  allowedParticipants?: { id: string; full_name: string; avatar_url: string | null }[];
  conversationType?: "business" | "platform";
  className?: string;
}

const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];

export function ChatPanel({ allowedParticipants = [], conversationType = "business", className }: ChatPanelProps) {
  const { user, businessId } = useAuth();
  const { toast } = useToast();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>([]);
  const [chatTitle, setChatTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<{ url: string; type: string; name: string } | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [contextMenu, setContextMenu] = useState<{ msgId: string; x: number; y: number } | null>(null);
  const [showEditGroup, setShowEditGroup] = useState(false);
  const [editGroupName, setEditGroupName] = useState("");
  const [editGroupUploading, setEditGroupUploading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const groupAvatarInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Fetch conversations the user is a member of
  const fetchConversations = useCallback(async () => {
    if (!user) return;
    try {
      const { data: memberData, error: memberError } = await supabase
        .from("chat_members")
        .select("conversation_id, last_read_at")
        .eq("user_id", user.id);

      if (memberError) throw memberError;
      if (!memberData || memberData.length === 0) {
        setConversations([]);
        setLoading(false);
        return;
      }

      const convIds = memberData.map((m) => m.conversation_id);
      const readMap = Object.fromEntries(memberData.map((m) => [m.conversation_id, m.last_read_at]));

      const { data: convData, error: convError } = await supabase
        .from("chat_conversations")
        .select("*")
        .in("id", convIds)
        .order("last_message_at", { ascending: false });

      if (convError) throw convError;

      const enriched = await Promise.all(
        (convData || []).map(async (conv) => {
          const [membersRes, unreadRes, lastMsgRes] = await Promise.all([
            supabase.from("chat_members").select("user_id").eq("conversation_id", conv.id),
            supabase.from("chat_messages").select("id", { count: "exact", head: true }).eq("conversation_id", conv.id).gt("created_at", readMap[conv.id] || "1970-01-01"),
            supabase.from("chat_messages").select("message").eq("conversation_id", conv.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
          ]);

          const memberIds = (membersRes.data || []).map((m) => m.user_id).filter((id) => id !== user.id);
          let members: { user_id: string; full_name: string; avatar_url: string | null }[] = [];
          if (memberIds.length > 0) {
            const { data: profiles } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", memberIds);
            members = (profiles || []).map((p) => ({ user_id: p.id, full_name: p.full_name, avatar_url: p.avatar_url }));
          }

          return { ...conv, members, unread_count: unreadRes.count || 0, last_message: lastMsgRes.data?.message };
        })
      );

      setConversations(enriched as Conversation[]);
    } catch (err) {
      console.error("Error fetching conversations:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  // Fetch messages for active conversation
  const fetchMessages = useCallback(async () => {
    if (!activeConversation) return;
    const { data, error } = await supabase
      .from("chat_messages")
      .select("*")
      .eq("conversation_id", activeConversation.id)
      .order("created_at", { ascending: true });

    if (error) { console.error("Error fetching messages:", error); return; }

    const senderIds = [...new Set((data || []).map((m) => m.sender_id))];
    let profileMap: Record<string, string> = {};
    if (senderIds.length > 0) {
      const { data: profiles } = await supabase.from("profiles").select("id, full_name").in("id", senderIds);
      profileMap = Object.fromEntries((profiles || []).map((p) => [p.id, p.full_name]));
    }

    setMessages((data || []).map((m) => ({ ...m, sender_name: profileMap[m.sender_id] || "User" })));

    if (user) {
      await supabase.from("chat_members").update({ last_read_at: new Date().toISOString() })
        .eq("conversation_id", activeConversation.id).eq("user_id", user.id);
    }
  }, [activeConversation, user]);

  // Fetch reactions for active conversation
  const fetchReactions = useCallback(async () => {
    if (!activeConversation) return;
    const msgIds = messages.map((m) => m.id).filter((id) => !id.startsWith("optimistic-"));
    if (msgIds.length === 0) { setReactions([]); return; }

    const { data } = await supabase
      .from("chat_reactions")
      .select("*")
      .in("message_id", msgIds);
    setReactions((data as Reaction[]) || []);
  }, [activeConversation, messages]);

  useEffect(() => { fetchConversations(); }, [fetchConversations]);
  useEffect(() => { fetchMessages(); }, [fetchMessages]);
  useEffect(() => { if (messages.length > 0) fetchReactions(); }, [messages.length, activeConversation]);
  useEffect(() => { scrollToBottom(); }, [messages]);

  // Close context menu on click anywhere
  useEffect(() => {
    const handler = () => setContextMenu(null);
    if (contextMenu) document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, [contextMenu]);

  // Real-time subscription
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel("chat-realtime")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (payload) => {
        const msg = payload.new as Message;
        if (activeConversation && msg.conversation_id === activeConversation.id) {
          if (msg.sender_id === user.id) {
            setMessages((prev) => {
              const withoutOptimistic = prev.filter((m) => !m.id.startsWith("optimistic-") || m.sender_id !== user.id);
              if (withoutOptimistic.some((m) => m.id === msg.id)) return withoutOptimistic;
              return [...withoutOptimistic, { ...msg, sender_name: "You" }];
            });
          } else {
            supabase.from("profiles").select("full_name").eq("id", msg.sender_id).single().then(({ data }) => {
              setMessages((prev) => {
                if (prev.some((m) => m.id === msg.id)) return prev;
                return [...prev, { ...msg, sender_name: data?.full_name || "User" }];
              });
            });
            supabase.from("chat_members").update({ last_read_at: new Date().toISOString() })
              .eq("conversation_id", activeConversation.id).eq("user_id", user.id).then();
          }
        }
        fetchConversations();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_reactions" }, () => {
        fetchReactions();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user, activeConversation, fetchConversations, fetchReactions]);

  // Create conversation (with duplicate check for 1:1)
  const createConversation = async () => {
    if (!user || selectedParticipants.length === 0) return;
    setCreating(true);
    try {
      const allMembers = [user.id, ...selectedParticipants];
      const title = chatTitle.trim() || null;

      if (selectedParticipants.length === 1) {
        const otherUser = selectedParticipants[0];
        const { data: existing } = await supabase
          .from("chat_conversations")
          .select("*")
          .eq("conversation_type", conversationType)
          .or(`and(participant_1.eq.${user.id},participant_2.eq.${otherUser}),and(participant_1.eq.${otherUser},participant_2.eq.${user.id})`)
          .maybeSingle();

        if (existing) {
          const { data: profiles } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", [otherUser]);
          setShowNewChat(false); setSelectedParticipants([]); setChatTitle("");
          setActiveConversation({ ...existing, members: (profiles || []).map((p) => ({ user_id: p.id, full_name: p.full_name, avatar_url: p.avatar_url })), unread_count: 0 } as Conversation);
          return;
        }
      }

      const { data: conv, error: convError } = await supabase
        .from("chat_conversations")
        .insert({ participant_1: user.id, participant_2: selectedParticipants[0], created_by: user.id, conversation_type: conversationType, business_id: conversationType === "business" ? businessId : null, title })
        .select().single();
      if (convError) throw convError;

      const { error: memberError } = await supabase.from("chat_members").insert(allMembers.map((uid) => ({ conversation_id: conv.id, user_id: uid })));
      if (memberError) throw memberError;

      setShowNewChat(false); setSelectedParticipants([]); setChatTitle("");
      await fetchConversations();

      const { data: profiles } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", selectedParticipants);
      setActiveConversation({ ...conv, members: (profiles || []).map((p) => ({ user_id: p.id, full_name: p.full_name, avatar_url: p.avatar_url })), unread_count: 0 } as Conversation);
    } catch (err: any) {
      console.error("Error creating conversation:", err);
      toast({ title: "Error", description: "Could not create conversation.", variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  // File upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast({ title: "File too large", description: "Max 10MB", variant: "destructive" }); return; }
    setUploading(true);
    try {
      const fileName = `chat/${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage.from("attachments").upload(fileName, file);
      if (uploadError) throw uploadError;
      const { data } = await supabase.storage.from("attachments").createSignedUrl(fileName, 3600);
      const type = file.type.startsWith("image/") ? "image" : "file";
      setPendingAttachment({ url: data?.signedUrl || fileName, type, name: file.name });
    } catch { toast({ title: "Upload failed", variant: "destructive" }); }
    finally { setUploading(false); if (fileInputRef.current) fileInputRef.current.value = ""; }
  };

  // Voice recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        setUploading(true);
        try {
          const fileName = `chat/voice-${Date.now()}.webm`;
          const { error } = await supabase.storage.from("attachments").upload(fileName, audioBlob);
          if (error) throw error;
          const { data } = await supabase.storage.from("attachments").createSignedUrl(fileName, 3600);
          setPendingAttachment({ url: data?.signedUrl || fileName, type: "voice", name: "Voice note" });
        } catch { toast({ title: "Upload failed", variant: "destructive" }); }
        finally { setUploading(false); }
      };
      mediaRecorder.start();
      setRecording(true);
    } catch { toast({ title: "Microphone access denied", variant: "destructive" }); }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") mediaRecorderRef.current.stop();
    setRecording(false);
  };

  // Send message
  const sendMessage = async () => {
    if ((!newMessage.trim() && !pendingAttachment) || !activeConversation || !user) return;
    const msgText = newMessage.trim() || (pendingAttachment ? (pendingAttachment.type === "voice" ? "🎤 Voice note" : `📎 ${pendingAttachment.name}`) : "");
    const attachmentUrl = pendingAttachment?.url || null;
    const attachmentType = pendingAttachment?.type || null;
    const replyToId = replyTo?.id?.startsWith("optimistic-") ? null : replyTo?.id || null;

    const optimisticMsg: Message = {
      id: `optimistic-${Date.now()}`, conversation_id: activeConversation.id, sender_id: user.id,
      message: msgText, created_at: new Date().toISOString(), sender_name: "You",
      attachment_url: attachmentUrl, attachment_type: attachmentType, reply_to_id: replyToId,
    };
    setMessages((prev) => [...prev, optimisticMsg]);
    setNewMessage(""); setPendingAttachment(null); setReplyTo(null);

    setSending(true);
    try {
      const { error } = await supabase.from("chat_messages").insert({
        conversation_id: activeConversation.id, sender_id: user.id, message: msgText,
        attachment_url: attachmentUrl, attachment_type: attachmentType, reply_to_id: replyToId,
      });
      if (error) { setMessages((prev) => prev.filter((m) => m.id !== optimisticMsg.id)); throw error; }
      supabase.functions.invoke("send-chat-email", { body: { conversation_id: activeConversation.id, sender_id: user.id, message: msgText } }).catch(() => {});
    } catch (err) { console.error("Error sending message:", err); }
    finally { setSending(false); }
  };

  // Reactions
  const toggleReaction = async (messageId: string, emoji: string) => {
    if (!user) return;
    const existing = reactions.find((r) => r.message_id === messageId && r.user_id === user.id && r.emoji === emoji);
    if (existing) {
      await supabase.from("chat_reactions").delete().eq("id", existing.id);
      setReactions((prev) => prev.filter((r) => r.id !== existing.id));
    } else {
      const { data } = await supabase.from("chat_reactions").insert({ message_id: messageId, user_id: user.id, emoji }).select().single();
      if (data) setReactions((prev) => [...prev, data as Reaction]);
    }
    setContextMenu(null);
  };

  // Group edit
  const handleGroupAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeConversation) return;
    setEditGroupUploading(true);
    try {
      const fileName = `chat/group-${activeConversation.id}-${Date.now()}.${file.name.split('.').pop()}`;
      const { error } = await supabase.storage.from("attachments").upload(fileName, file);
      if (error) throw error;
      const { data } = await supabase.storage.from("attachments").createSignedUrl(fileName, 3600);
      const newAvatarUrl = data?.signedUrl || fileName;
      await supabase.from("chat_conversations").update({ avatar_url: newAvatarUrl }).eq("id", activeConversation.id);
      setActiveConversation({ ...activeConversation, avatar_url: newAvatarUrl });
      fetchConversations();
      toast({ title: "Group image updated" });
    } catch { toast({ title: "Upload failed", variant: "destructive" }); }
    finally { setEditGroupUploading(false); }
  };

  const saveGroupName = async () => {
    if (!activeConversation || !editGroupName.trim()) return;
    await supabase.from("chat_conversations").update({ title: editGroupName.trim() }).eq("id", activeConversation.id);
    setActiveConversation({ ...activeConversation, title: editGroupName.trim() });
    fetchConversations();
    setShowEditGroup(false);
    toast({ title: "Group name updated" });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const getConversationLabel = (conv: Conversation) => {
    if (conv.title) return conv.title;
    if (conv.members.length === 1) return conv.members[0].full_name;
    return conv.members.map((m) => m.full_name).join(", ");
  };

  const getConversationAvatar = (conv: Conversation) => {
    if (conv.avatar_url) return conv.avatar_url;
    if (conv.members.length === 1) return conv.members[0].avatar_url;
    return null;
  };

  const isGroupChat = (conv: Conversation) => conv.members.length > 1;

  const getReplyMessage = (replyToId: string | null | undefined) => {
    if (!replyToId) return null;
    return messages.find((m) => m.id === replyToId);
  };

  const getMessageReactions = (messageId: string) => {
    const msgReactions = reactions.filter((r) => r.message_id === messageId);
    const grouped: Record<string, { emoji: string; count: number; userReacted: boolean }> = {};
    msgReactions.forEach((r) => {
      if (!grouped[r.emoji]) grouped[r.emoji] = { emoji: r.emoji, count: 0, userReacted: false };
      grouped[r.emoji].count++;
      if (r.user_id === user?.id) grouped[r.emoji].userReacted = true;
    });
    return Object.values(grouped);
  };

  // Context menu handlers
  const handleContextMenu = (e: React.MouseEvent, msgId: string) => {
    e.preventDefault();
    setContextMenu({ msgId, x: e.clientX, y: e.clientY });
  };

  const handleTouchStart = (msgId: string, e: React.TouchEvent) => {
    longPressTimerRef.current = setTimeout(() => {
      const touch = e.touches[0];
      setContextMenu({ msgId, x: touch.clientX, y: touch.clientY });
    }, 500);
  };

  const handleTouchEnd = () => {
    if (longPressTimerRef.current) { clearTimeout(longPressTimerRef.current); longPressTimerRef.current = null; }
  };

  // Active chat view
  if (activeConversation) {
    return (
      <div className={cn("flex flex-col h-[600px] rounded-2xl bg-card shadow-card overflow-hidden relative", className)}>
        {/* Header */}
        <div className="flex items-center gap-3 p-4 border-b border-border">
          <Button variant="ghost" size="icon" onClick={() => { setActiveConversation(null); setReplyTo(null); }}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          {isGroupChat(activeConversation) ? (
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center overflow-hidden">
              {activeConversation.avatar_url ? (
                <img src={activeConversation.avatar_url} alt="Group" className="h-full w-full object-cover" />
              ) : (
                <Users className="h-5 w-5 text-primary" />
              )}
            </div>
          ) : (
            <Avatar size="md" src={getConversationAvatar(activeConversation)} fallback={getConversationLabel(activeConversation)} />
          )}
          <div className="flex-1">
            <p className="font-semibold">{getConversationLabel(activeConversation)}</p>
            {isGroupChat(activeConversation) && (
              <p className="text-xs text-muted-foreground">{activeConversation.members.length + 1} members</p>
            )}
          </div>
          {isGroupChat(activeConversation) && (
            <Button variant="ghost" size="icon" onClick={() => { setEditGroupName(activeConversation.title || ""); setShowEditGroup(true); }}>
              <Pencil className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Messages */}
        <ScrollArea className="flex-1 p-4">
          <div className="space-y-3">
            {messages.length === 0 && (
              <p className="text-center text-muted-foreground text-sm py-8">No messages yet. Say hello! 👋</p>
            )}
            {messages.map((msg) => {
              const isMe = msg.sender_id === user?.id;
              const replyMsg = getReplyMessage(msg.reply_to_id);
              const msgReactions = getMessageReactions(msg.id);

              return (
                <div
                  key={msg.id}
                  className={cn("flex", isMe ? "justify-end" : "justify-start")}
                  onContextMenu={(e) => handleContextMenu(e, msg.id)}
                  onTouchStart={(e) => handleTouchStart(msg.id, e)}
                  onTouchEnd={handleTouchEnd}
                  onTouchMove={handleTouchEnd}
                >
                  <div className={cn(
                    "max-w-[75%] rounded-2xl px-4 py-2.5 relative",
                    isMe ? "bg-primary text-primary-foreground rounded-br-md" : "bg-muted text-foreground rounded-bl-md"
                  )}>
                    {isGroupChat(activeConversation) && !isMe && (
                      <p className="text-[11px] font-medium mb-0.5 opacity-70">{msg.sender_name}</p>
                    )}

                    {/* Reply preview */}
                    {replyMsg && (
                      <div className={cn(
                        "text-[11px] mb-1.5 px-2 py-1 rounded border-l-2",
                        isMe ? "bg-primary-foreground/10 border-primary-foreground/40" : "bg-background/50 border-primary/40"
                      )}>
                        <p className="font-medium opacity-70">{replyMsg.sender_name}</p>
                        <p className="truncate opacity-60">{replyMsg.message}</p>
                      </div>
                    )}

                    {/* Attachment rendering */}
                    {msg.attachment_url && msg.attachment_type === "image" && (
                      <SignedLink href={msg.attachment_url} className="block mb-1">
                        <SignedImage src={msg.attachment_url} alt="Attachment" className="max-w-full rounded-lg max-h-48 object-cover" />
                      </SignedLink>
                    )}
                    {msg.attachment_url && msg.attachment_type === "voice" && (
                      <SignedAudio src={msg.attachment_url} className="max-w-full mb-1" />
                    )}
                    {msg.attachment_url && msg.attachment_type === "file" && (
                      <SignedLink href={msg.attachment_url}
                        className={cn("flex items-center gap-2 mb-1 text-sm underline", isMe ? "text-primary-foreground" : "text-primary")}>
                        <FileText className="h-4 w-4" />
                        {msg.message.replace("📎 ", "")}
                      </SignedLink>
                    )}
                    {msg.attachment_type !== "file" && (
                      <p className="text-sm whitespace-pre-wrap">{msg.message}</p>
                    )}
                    <p className={cn("text-[10px] mt-1", isMe ? "text-primary-foreground/60" : "text-muted-foreground")}>
                      {format(new Date(msg.created_at), "h:mm a")}
                    </p>

                    {/* Reactions display */}
                    {msgReactions.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {msgReactions.map((r) => (
                          <button
                            key={r.emoji}
                            onClick={() => toggleReaction(msg.id, r.emoji)}
                            className={cn(
                              "inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded-full border transition-colors",
                              r.userReacted
                                ? "bg-primary/20 border-primary/40"
                                : "bg-muted border-border hover:bg-muted/80"
                            )}
                          >
                            <span>{r.emoji}</span>
                            <span className="text-[10px]">{r.count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Context menu (reactions + reply) */}
        {contextMenu && (
          <div
            className="fixed z-50 bg-popover border border-border rounded-xl shadow-lg p-2 flex flex-col gap-1 animate-in fade-in zoom-in-95"
            style={{ top: contextMenu.y, left: contextMenu.x, transform: "translate(-50%, -100%)" }}
          >
            <div className="flex gap-1 px-1">
              {REACTION_EMOJIS.map((emoji) => (
                <button key={emoji} onClick={() => toggleReaction(contextMenu.msgId, emoji)}
                  className="text-lg hover:scale-125 transition-transform p-1">{emoji}</button>
              ))}
            </div>
            <button
              className="flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg hover:bg-muted transition-colors"
              onClick={() => {
                const msg = messages.find((m) => m.id === contextMenu.msgId);
                if (msg) setReplyTo(msg);
                setContextMenu(null);
              }}
            >
              <Reply className="h-3.5 w-3.5" /> Reply
            </button>
          </div>
        )}

        {/* Input area */}
        <div className="p-4 border-t border-border space-y-2">
          {/* Reply preview */}
          {replyTo && (
            <div className="flex items-center gap-2 p-2 rounded-lg bg-muted text-sm">
              <Reply className="h-4 w-4 text-primary shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-primary">{replyTo.sender_name}</p>
                <p className="truncate text-muted-foreground">{replyTo.message}</p>
              </div>
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0 shrink-0" onClick={() => setReplyTo(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}
          {/* Pending attachment preview */}
          {pendingAttachment && (
            <div className="flex items-center gap-2 p-2 rounded-lg bg-muted text-sm">
              {pendingAttachment.type === "image" && <ImageIcon className="h-4 w-4 text-primary" />}
              {pendingAttachment.type === "file" && <FileText className="h-4 w-4 text-primary" />}
              {pendingAttachment.type === "voice" && <Mic className="h-4 w-4 text-primary" />}
              <span className="flex-1 truncate">{pendingAttachment.name}</span>
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => setPendingAttachment(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}
          <input ref={fileInputRef} type="file" className="hidden" accept="image/*,.pdf,.doc,.docx,.xlsx,.txt" onChange={handleFileUpload} />
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => fileInputRef.current?.click()} disabled={uploading || sending}>
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={recording ? stopRecording : startRecording} disabled={uploading || sending}
              className={recording ? "text-destructive animate-pulse" : ""}>
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
            <Input placeholder="Type a message..." value={newMessage} onChange={(e) => setNewMessage(e.target.value)} onKeyDown={handleKeyDown} disabled={sending} className="flex-1" />
            <Button onClick={sendMessage} disabled={sending || (!newMessage.trim() && !pendingAttachment)} size="icon">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {/* Edit Group Dialog */}
        <Dialog open={showEditGroup} onOpenChange={setShowEditGroup}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Edit Group</DialogTitle>
              <DialogDescription>Update the group name and profile image.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="flex flex-col items-center gap-3">
                <div className="relative h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center overflow-hidden cursor-pointer group"
                  onClick={() => groupAvatarInputRef.current?.click()}>
                  {activeConversation.avatar_url ? (
                    <img src={activeConversation.avatar_url} alt="Group" className="h-full w-full object-cover" />
                  ) : (
                    <Users className="h-8 w-8 text-primary" />
                  )}
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    {editGroupUploading ? <Loader2 className="h-5 w-5 text-white animate-spin" /> : <Pencil className="h-5 w-5 text-white" />}
                  </div>
                </div>
                <input ref={groupAvatarInputRef} type="file" className="hidden" accept="image/*" onChange={handleGroupAvatarUpload} />
                <p className="text-xs text-muted-foreground">Tap to change group image</p>
              </div>
              <div className="space-y-2">
                <Label>Group Name</Label>
                <Input value={editGroupName} onChange={(e) => setEditGroupName(e.target.value)} placeholder="Enter group name" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowEditGroup(false)}>Cancel</Button>
              <Button onClick={saveGroupName} disabled={!editGroupName.trim()}>Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // Conversation list view
  return (
    <div className={cn("rounded-2xl bg-card shadow-card overflow-hidden", className)}>
      <div className="p-4 border-b border-border flex items-center justify-between">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-primary" /> Messages
        </h2>
        {allowedParticipants.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => setShowNewChat(true)}>
            <Plus className="h-4 w-4 mr-1" /> New Chat
          </Button>
        )}
      </div>

      {loading ? (
        <div className="p-6 space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center gap-3 animate-pulse">
              <div className="h-10 w-10 rounded-full bg-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-muted rounded w-1/3" />
                <div className="h-3 bg-muted rounded w-2/3" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div>
          {conversations.map((conv) => (
            <button key={conv.id} onClick={() => setActiveConversation(conv)}
              className="w-full flex items-center gap-3 p-4 hover:bg-muted/50 transition-colors border-b border-border/50 text-left">
              <div className="relative">
                {isGroupChat(conv) ? (
                  <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center overflow-hidden">
                    {conv.avatar_url ? (
                      <img src={conv.avatar_url} alt="Group" className="h-full w-full object-cover" />
                    ) : (
                      <Users className="h-5 w-5 text-primary" />
                    )}
                  </div>
                ) : (
                  <Avatar size="md" src={getConversationAvatar(conv)} fallback={getConversationLabel(conv)} />
                )}
                {conv.unread_count > 0 && (
                  <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-medium">
                    {conv.unread_count}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-sm truncate">{getConversationLabel(conv)}</p>
                  {conv.last_message_at && (
                    <span className="text-xs text-muted-foreground">{format(new Date(conv.last_message_at), "h:mm a")}</span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground truncate mt-0.5">{conv.last_message || "No messages yet"}</p>
              </div>
            </button>
          ))}
          {conversations.length === 0 && (
            <div className="p-8 text-center">
              <MessageSquare className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
              <p className="text-muted-foreground text-sm">No conversations yet</p>
              {allowedParticipants.length > 0 && (
                <Button size="sm" variant="outline" className="mt-3" onClick={() => setShowNewChat(true)}>
                  <Plus className="h-4 w-4 mr-1" /> Start a chat
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* New Chat Dialog */}
      <Dialog open={showNewChat} onOpenChange={setShowNewChat}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Conversation</DialogTitle>
            <DialogDescription>Select members to start chatting.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Group Name (optional)</Label>
              <Input placeholder="e.g. Team Updates" value={chatTitle} onChange={(e) => setChatTitle(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Select Members</Label>
              <div className="rounded-lg border p-3 max-h-48 overflow-y-auto space-y-2">
                {allowedParticipants.map((p) => (
                  <label key={p.id} className="flex items-center gap-3 p-1.5 rounded-lg hover:bg-muted/50 cursor-pointer">
                    <Checkbox checked={selectedParticipants.includes(p.id)}
                      onCheckedChange={(checked) => setSelectedParticipants((prev) => checked ? [...prev, p.id] : prev.filter((id) => id !== p.id))} />
                    <Avatar size="sm" src={p.avatar_url} fallback={p.full_name} />
                    <span className="text-sm">{p.full_name}</span>
                  </label>
                ))}
                {allowedParticipants.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-2">No participants available</p>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{selectedParticipants.length} selected</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNewChat(false)}>Cancel</Button>
            <Button onClick={createConversation} disabled={creating || selectedParticipants.length === 0}>
              {creating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
