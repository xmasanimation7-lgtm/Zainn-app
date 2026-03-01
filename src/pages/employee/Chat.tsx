/**
 * Employee Chat Page
 * Employee can chat with admins in their business.
 * Uses list_business_admin_profiles RPC for secure data fetching.
 */
import { useEffect, useState } from "react";
import { MobileLayout } from "@/components/layout/MobileLayout";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { supabase } from "@/integrations/supabase/client";

export default function EmployeeChat() {
  const [admins, setAdmins] = useState<{ id: string; full_name: string; avatar_url: string | null }[]>([]);

  useEffect(() => {
    const fetchAdmins = async () => {
      const { data, error } = await supabase.rpc("list_business_admin_profiles");
      if (error) {
        console.error("Error fetching admins:", error);
        return;
      }
      setAdmins((data || []).map((p) => ({ id: p.id, full_name: p.full_name, avatar_url: p.avatar_url })));
    };

    fetchAdmins();
  }, []);

  return (
    <MobileLayout title="Chat">
      <div className="animate-fade-in">
        <ChatPanel allowedParticipants={admins} conversationType="business" />
      </div>
    </MobileLayout>
  );
}
