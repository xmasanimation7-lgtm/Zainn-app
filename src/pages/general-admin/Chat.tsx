/**
 * General Admin Chat Page
 * General admin can chat with all business admins.
 * Uses list_platform_business_admin_profiles RPC for secure data fetching.
 */
import { useEffect, useState } from "react";
import { GeneralAdminLayout } from "@/components/layout/GeneralAdminLayout";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { supabase } from "@/integrations/supabase/client";

export default function GeneralAdminChat() {
  const [admins, setAdmins] = useState<{ id: string; full_name: string; avatar_url: string | null }[]>([]);

  useEffect(() => {
    const fetchAdmins = async () => {
      const { data, error } = await supabase.rpc("list_platform_business_admin_profiles");
      if (error) {
        console.error("Error fetching business admins:", error);
        return;
      }
      setAdmins((data || []).map((p) => ({ id: p.id, full_name: p.full_name, avatar_url: p.avatar_url })));
    };

    fetchAdmins();
  }, []);

  return (
    <GeneralAdminLayout>
      <div className="space-y-6 animate-fade-in">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Chat</h1>
          <p className="text-muted-foreground mt-1">Message business administrators</p>
        </div>
        <ChatPanel allowedParticipants={admins} conversationType="platform" />
      </div>
    </GeneralAdminLayout>
  );
}
