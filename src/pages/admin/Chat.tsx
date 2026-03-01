/**
 * Admin Chat Page
 * Admin can chat with employees in their business.
 * Uses list_business_employee_profiles RPC for secure data fetching.
 */
import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { supabase } from "@/integrations/supabase/client";

export default function AdminChat() {
  const [employees, setEmployees] = useState<{ id: string; full_name: string; avatar_url: string | null }[]>([]);

  useEffect(() => {
    const fetchEmployees = async () => {
      const { data, error } = await supabase.rpc("list_business_employee_profiles");
      if (error) {
        console.error("Error fetching employees:", error);
        return;
      }
      setEmployees((data || []).map((p) => ({ id: p.id, full_name: p.full_name, avatar_url: p.avatar_url })));
    };

    fetchEmployees();
  }, []);

  return (
    <AdminLayout>
      <div className="space-y-6 animate-fade-in">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Chat</h1>
          <p className="text-muted-foreground mt-1">Message your team members</p>
        </div>
        <ChatPanel allowedParticipants={employees} conversationType="business" />
      </div>
    </AdminLayout>
  );
}
