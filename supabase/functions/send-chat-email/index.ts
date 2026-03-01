import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("Supabase environment variables are not configured");
    }

    // --- Authentication: verify caller identity ---
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const authenticatedUserId = userData.user.id;

    const body = await req.json();
    const conversation_id = typeof body.conversation_id === "string" ? body.conversation_id.trim() : "";
    const sender_id = typeof body.sender_id === "string" ? body.sender_id.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 5000) : "";

    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!conversation_id || !UUID_RE.test(conversation_id) || !sender_id || !UUID_RE.test(sender_id) || !message) {
      return new Response(JSON.stringify({ error: "Missing or invalid required fields" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // --- Authorization: sender_id must match authenticated user ---
    if (sender_id !== authenticatedUserId) {
      return new Response(JSON.stringify({ error: "Forbidden: sender_id mismatch" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Use service role client for admin DB operations
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // --- Authorization: verify user is a member of the conversation ---
    const { data: membership } = await supabase
      .from("chat_members")
      .select("user_id")
      .eq("conversation_id", conversation_id)
      .eq("user_id", authenticatedUserId)
      .maybeSingle();

    if (!membership) {
      return new Response(JSON.stringify({ error: "Forbidden: not a conversation member" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get sender profile
    const { data: senderProfile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", sender_id)
      .single();

    // Get all members of the conversation except the sender
    const { data: members } = await supabase
      .from("chat_members")
      .select("user_id")
      .eq("conversation_id", conversation_id)
      .neq("user_id", sender_id);

    if (!members || members.length === 0) {
      return new Response(JSON.stringify({ success: true, sent: 0 }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const recipientIds = members.map((m) => m.user_id);

    // Get recipient emails from auth.users via service role
    const emailPromises = recipientIds.map(async (uid: string) => {
      const { data } = await supabase.auth.admin.getUserById(uid);
      return data?.user?.email;
    });

    const emails = (await Promise.all(emailPromises)).filter(Boolean) as string[];

    if (emails.length === 0) {
      return new Response(JSON.stringify({ success: true, sent: 0 }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const senderName = senderProfile?.full_name || "Someone";

    // Send email via Resend to each recipient
    const sendPromises = emails.map(async (email) => {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Zainn <noreply@zainn.app>",
          to: [email],
          subject: `New message from ${senderName}`,
          text: `You have a new message from ${senderName}.\n\nKindly open www.zainn.app, login and check.`,
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        console.error(`Resend error for ${email}: ${res.status} ${body}`);
      }
    });

    await Promise.all(sendPromises);

    return new Response(
      JSON.stringify({ success: true, sent: emails.length }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    console.error("Error in send-chat-email:", error);
    return new Response(
      JSON.stringify({ success: false, error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
