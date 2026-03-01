/**
 * send-admin-notification Edge Function
 * 
 * Sends email notifications to business admins for key events:
 * - task_assigned, task_updated, task_completed, task_proof_submitted, task_proof_reviewed
 * - attendance_checkin, attendance_checkout
 * - leave_request
 * - chat_message
 * 
 * Body: { event_type, business_id, data: {...} }
 * Called internally (service role) from triggers / client code.
 */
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
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY not configured");

    // Authenticate caller
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const body = await req.json();
    const { event_type, business_id, data: eventData } = body;

    if (!event_type || !business_id) {
      return new Response(JSON.stringify({ error: "event_type and business_id are required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get all admin profiles for this business
    const { data: adminProfiles } = await supabase
      .from("profiles")
      .select("id, full_name")
      .eq("business_id", business_id);

    if (!adminProfiles || adminProfiles.length === 0) {
      return new Response(JSON.stringify({ success: true, sent: 0 }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Filter only admins
    const { data: adminRoles } = await supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin")
      .in("user_id", adminProfiles.map((p: any) => p.id));

    const adminIds = (adminRoles || []).map((r: any) => r.user_id);
    if (adminIds.length === 0) {
      return new Response(JSON.stringify({ success: true, sent: 0 }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get admin emails
    const emailPromises = adminIds.map(async (uid: string) => {
      const { data } = await supabase.auth.admin.getUserById(uid);
      const profile = adminProfiles.find((p: any) => p.id === uid);
      return { email: data?.user?.email, name: profile?.full_name || "Admin" };
    });
    const adminContacts = (await Promise.all(emailPromises)).filter((c) => c.email);

    if (adminContacts.length === 0) {
      return new Response(JSON.stringify({ success: true, sent: 0 }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build email content based on event type
    const emailContent = buildEmailContent(event_type, eventData);
    if (!emailContent) {
      return new Response(JSON.stringify({ success: true, sent: 0, reason: "unknown event" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Send emails
    const sends = adminContacts.map(async (contact) => {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Zainn <noreply@zainn.app>",
          to: [contact.email!],
          subject: emailContent.subject,
          html: buildHtmlEmail(emailContent.subject, emailContent.body, contact.name),
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        console.error(`Resend error for ${contact.email}: ${res.status} ${txt}`);
      }
    });

    await Promise.all(sends);

    return new Response(JSON.stringify({ success: true, sent: adminContacts.length }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    console.error("send-admin-notification error:", err);
    return new Response(JSON.stringify({ success: false, error: "Internal server error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function buildEmailContent(eventType: string, data: any): { subject: string; body: string } | null {
  switch (eventType) {
    case "task_assigned":
      return {
        subject: `New Task Assigned: ${data.task_title}`,
        body: `<p>A new task has been assigned to <strong>${data.employee_name}</strong>.</p>
               <p><strong>Task:</strong> ${data.task_title}</p>
               ${data.priority ? `<p><strong>Priority:</strong> ${data.priority}</p>` : ""}
               ${data.due_date ? `<p><strong>Due Date:</strong> ${data.due_date}</p>` : ""}
               <p>Log in to <a href="https://zainnadmin.lovable.app">Zainn</a> to view the task.</p>`,
      };
    case "task_proof_submitted":
      return {
        subject: `Proof of Work Submitted: ${data.task_title}`,
        body: `<p><strong>${data.employee_name}</strong> has submitted proof of work for a task requiring your review.</p>
               <p><strong>Task:</strong> ${data.task_title}</p>
               <p><strong>Description:</strong> ${data.proof_description || "No description provided"}</p>
               <p>Log in to <a href="https://zainnadmin.lovable.app">Zainn</a> to review and approve or decline.</p>`,
      };
    case "task_status_changed":
      return {
        subject: `Task Status Updated: ${data.task_title}`,
        body: `<p>The task <strong>${data.task_title}</strong> status has been changed to <strong>${data.new_status?.replace("_", " ")}</strong> by <strong>${data.employee_name}</strong>.</p>
               <p>Log in to <a href="https://zainnadmin.lovable.app">Zainn</a> to view details.</p>`,
      };
    case "attendance_checkin":
      return {
        subject: `Check-in: ${data.employee_name}`,
        body: `<p><strong>${data.employee_name}</strong> has checked in.</p>
               <p><strong>Time:</strong> ${data.time}</p>
               <p><strong>Status:</strong> ${data.status}</p>
               ${data.location ? `<p><strong>Location:</strong> <a href="https://maps.google.com/?q=${data.location}">View on map</a></p>` : ""}
               <p>Log in to <a href="https://zainnadmin.lovable.app">Zainn</a> to view attendance.</p>`,
      };
    case "attendance_checkout":
      return {
        subject: `Check-out: ${data.employee_name}`,
        body: `<p><strong>${data.employee_name}</strong> has checked out.</p>
               <p><strong>Time:</strong> ${data.time}</p>
               ${data.location ? `<p><strong>Location:</strong> <a href="https://maps.google.com/?q=${data.location}">View on map</a></p>` : ""}
               <p>Log in to <a href="https://zainnadmin.lovable.app">Zainn</a> to view attendance.</p>`,
      };
    case "leave_request":
      return {
        subject: `Leave Request: ${data.employee_name}`,
        body: `<p><strong>${data.employee_name}</strong> has submitted a leave request.</p>
               <p><strong>From:</strong> ${data.start_date}</p>
               <p><strong>To:</strong> ${data.end_date}</p>
               ${data.reason ? `<p><strong>Reason:</strong> ${data.reason}</p>` : ""}
               <p>Log in to <a href="https://zainnadmin.lovable.app">Zainn</a> to approve or decline.</p>`,
      };
    case "chat_message":
      return {
        subject: `New Message from ${data.sender_name}`,
        body: `<p>You have a new message from <strong>${data.sender_name}</strong>.</p>
               <p>Log in to <a href="https://zainnadmin.lovable.app">Zainn</a> to reply.</p>`,
      };
    default:
      return null;
  }
}

function buildHtmlEmail(subject: string, body: string, recipientName: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:32px 0;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
        <tr>
          <td style="background:linear-gradient(135deg,#1a9b7b,#0d6e57);padding:32px;text-align:center;">
            <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:bold;">Zainn</h1>
            <p style="color:rgba(255,255,255,0.8);margin:8px 0 0;font-size:14px;">Workforce Management</p>
          </td>
        </tr>
        <tr>
          <td style="padding:32px;">
            <p style="color:#555;font-size:15px;margin:0 0 16px;">Hi <strong>${recipientName}</strong>,</p>
            <div style="color:#333;font-size:15px;line-height:1.6;">${body}</div>
          </td>
        </tr>
        <tr>
          <td style="background:#f9f9f9;padding:16px 32px;border-top:1px solid #eee;">
            <p style="color:#aaa;font-size:12px;margin:0;text-align:center;">
              You received this email because you are an administrator on Zainn.
              <br>© ${new Date().getFullYear()} Zainn. All rights reserved.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
