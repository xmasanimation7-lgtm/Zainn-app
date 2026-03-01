/**
 * password-reset-otp Edge Function
 * 
 * Handles OTP-based password reset:
 *   "send-code"   — generates 6-digit code, stores in DB, emails it via Resend
 *   "verify-code"  — checks if code is valid and not expired
 *   "reset-password" — verifies code + sets new password
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function generate6DigitCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { action, ...payload } = await req.json();
    console.log(`password-reset-otp action: ${action}`);

    // ── SEND CODE ──
    if (action === "send-code") {
      const { email } = payload;
      if (!email || typeof email !== "string" || !EMAIL_RE.test(email) || email.length > 255) {
        return new Response(JSON.stringify({ error: "A valid email is required" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // ── Rate limiting: max 3 requests per email per minute ──
      const oneMinuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
      const { data: recentCodes, error: rateErr } = await supabaseAdmin
        .from("password_reset_codes")
        .select("created_at")
        .eq("email", email.toLowerCase())
        .gte("created_at", oneMinuteAgo);

      if (!rateErr && recentCodes && recentCodes.length >= 3) {
        return new Response(
          JSON.stringify({ error: "Too many password reset requests. Please wait 1 minute and try again." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": "60" } }
        );
      }

      // Check if the user exists
      const { data: users, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
      if (listErr) {
        console.error("Error listing users:", listErr);
        return new Response(JSON.stringify({ error: "Server error" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const userExists = users.users.some((u: any) => u.email?.toLowerCase() === email.toLowerCase());
      if (!userExists) {
        // Don't reveal whether account exists — return success anyway
        return new Response(JSON.stringify({ success: true }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Invalidate any existing unused codes for this email
      await supabaseAdmin
        .from("password_reset_codes")
        .update({ used: true })
        .eq("email", email.toLowerCase())
        .eq("used", false);

      // Generate and store code (expires in 10 minutes)
      const code = generate6DigitCode();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

      const { error: insertErr } = await supabaseAdmin
        .from("password_reset_codes")
        .insert({ email: email.toLowerCase(), code, expires_at: expiresAt });

      if (insertErr) {
        console.error("Error storing code:", insertErr);
        return new Response(JSON.stringify({ error: "Failed to generate code" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Send email via Resend
      if (resendApiKey) {
        try {
          const emailRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify({
              from: "Zainn <noreply@zainn.app>",
              to: [email],
              subject: "Your Password Reset Code",
              html: `
                <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px;">
                  <h2 style="color: #1a1a1a; margin-bottom: 16px;">Password Reset</h2>
                  <p style="color: #666; margin-bottom: 24px;">You requested a password reset. Use the code below to verify your identity:</p>
                  <div style="background: #f5f5f5; border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 24px;">
                    <span style="font-size: 36px; font-weight: bold; letter-spacing: 8px; color: #1a1a1a;">${code}</span>
                  </div>
                  <p style="color: #999; font-size: 14px;">This code expires in 10 minutes. If you didn't request this, ignore this email.</p>
                </div>
              `,
            }),
          });
          const emailResult = await emailRes.json();
          console.log("Email sent:", emailResult);
        } catch (emailErr) {
          console.error("Email send error:", emailErr);
          // Still return success — code is stored, user can retry
        }
      } else {
        console.warn("RESEND_API_KEY not set, code stored but email not sent.");
      }

      return new Response(JSON.stringify({ success: true }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── VERIFY CODE ──
    if (action === "verify-code") {
      const { email, code } = payload;
      if (!email || typeof email !== "string" || !EMAIL_RE.test(email) || email.length > 255 || !code || typeof code !== "string" || !/^\d{6}$/.test(code)) {
        return new Response(JSON.stringify({ error: "Valid email and 6-digit code are required" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: codeRecord, error: fetchErr } = await supabaseAdmin
        .from("password_reset_codes")
        .select("*")
        .eq("email", email.toLowerCase())
        .eq("code", code)
        .eq("used", false)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (fetchErr || !codeRecord) {
        return new Response(JSON.stringify({ error: "Invalid or expired code" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ valid: true }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── RESET PASSWORD ──
    if (action === "reset-password") {
      const { email, code, new_password } = payload;
      if (!email || typeof email !== "string" || !EMAIL_RE.test(email) || email.length > 255 || !code || typeof code !== "string" || !/^\d{6}$/.test(code)) {
        return new Response(JSON.stringify({ error: "Valid email and 6-digit code are required" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!new_password || typeof new_password !== "string" || new_password.length < 8 || new_password.length > 128) {
        return new Response(JSON.stringify({ error: "Password must be between 8 and 128 characters" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Verify code once more
      const { data: codeRecord, error: fetchErr } = await supabaseAdmin
        .from("password_reset_codes")
        .select("*")
        .eq("email", email.toLowerCase())
        .eq("code", code)
        .eq("used", false)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (fetchErr || !codeRecord) {
        return new Response(JSON.stringify({ error: "Invalid or expired code" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Mark code as used
      await supabaseAdmin
        .from("password_reset_codes")
        .update({ used: true })
        .eq("id", codeRecord.id);

      // Find user by email and update password
      const { data: users } = await supabaseAdmin.auth.admin.listUsers();
      const targetUser = users?.users?.find((u: any) => u.email?.toLowerCase() === email.toLowerCase());

      if (!targetUser) {
        return new Response(JSON.stringify({ error: "User not found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(targetUser.id, {
        password: new_password,
      });

      if (updateErr) {
        return new Response(JSON.stringify({ error: updateErr.message }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      console.log(`Password reset via OTP for ${email}`);

      return new Response(JSON.stringify({ success: true }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("password-reset-otp error:", error);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
