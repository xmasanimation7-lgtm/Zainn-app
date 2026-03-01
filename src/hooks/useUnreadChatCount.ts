/**
 * useUnreadChatCount — Returns total unread chat message count across all conversations.
 * Subscribes to realtime updates for instant badge changes.
 */
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export function useUnreadChatCount() {
  const { user } = useAuth();
  const [count, setCount] = useState(0);

  const fetchCount = useCallback(async () => {
    if (!user) { setCount(0); return; }

    const { data: members } = await supabase
      .from("chat_members")
      .select("conversation_id, last_read_at")
      .eq("user_id", user.id);

    if (!members || members.length === 0) { setCount(0); return; }

    let total = 0;
    await Promise.all(
      members.map(async (m) => {
        const { count: c } = await supabase
          .from("chat_messages")
          .select("id", { count: "exact", head: true })
          .eq("conversation_id", m.conversation_id)
          .neq("sender_id", user.id)  // don't count own messages as unread
          .gt("created_at", m.last_read_at || "1970-01-01");
        total += c || 0;
      })
    );
    setCount(total);
  }, [user]);

  useEffect(() => { fetchCount(); }, [fetchCount]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel("unread-badge")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, () => {
        fetchCount();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, fetchCount]);

  return count;
}
