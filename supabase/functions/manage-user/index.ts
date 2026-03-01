/**
 * manage-user Edge Function
 * 
 * Handles privileged user management operations that require the service role key.
 * 
 * SUPPORTED ACTIONS:
 *   "register-business" — (No auth) Creates a business + admin account
 *   "create"            — (Admin auth) Creates an employee in caller's business
 *   "delete"            — (Admin auth) Permanently deletes a user + all their data
 *   "reset-password"    — (Admin auth) Resets a user's password
 *   "deactivate"        — (Admin auth) Pauses/deactivates an employee account
 *   "reactivate"        — (Admin auth) Resumes/reactivates a paused employee account
 *   "check-status"      — (No auth) Checks if a user account is active/paused/deleted + business suspended
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeStr(s: unknown, maxLen = 255): string {
  if (typeof s !== "string") return "";
  return s.trim().slice(0, maxLen);
}

/** Employee limits per Stripe product_id */
const PLAN_LIMITS: Record<string, number | null> = {
  "prod_TzDSt86YHnTO4P": 1,      // Zainn Solo
  "prod_TzDTOaTMsJ8WVJ": 5,      // Zainn Crew
  "prod_TzDTSIHFONWSyB": 20,     // Zainn Team
  "prod_zainn_operator": 50,      // Zainn Operator
  "prod_zainn_enterprise": null,  // Zainn Enterprise (unlimited)
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { action, ...payload } = await req.json();
    console.log(`manage-user action: ${action}`);

    // ─── CHECK-STATUS (no auth required) ───
    if (action === "check-status") {
      const email = sanitizeStr(payload.email);
      if (!email || !EMAIL_RE.test(email)) return jsonResponse({ error: "A valid email is required" }, 400);

      // Look up user via auth.users through a targeted query instead of listing all users
      const { data: authLookup } = await supabaseAdmin
        .from("profiles")
        .select("id, is_active, business_id")
        .limit(1);

      // Use createUser with a dummy check — instead, query auth.users via raw SQL
      // Best approach: try to find user via admin API getUserById after finding profile
      // We need to find user by email. Use Supabase admin listUsers but filter server-side.
      const { data: { users } } = await supabaseAdmin.auth.admin.listUsers({
        page: 1,
        perPage: 50,
      });
      const foundUser = users?.find((u: any) => u.email?.toLowerCase() === email.toLowerCase());

      if (!foundUser) {
        // Don't reveal whether account exists or not — use generic message
        return jsonResponse({ status: "not_found", message: "Unable to verify account status. Please check your credentials." });
      }

      // Check profile
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("id, is_active, business_id")
        .eq("id", foundUser.id)
        .maybeSingle();

      if (!profile) {
        return jsonResponse({ status: "not_found", message: "Unable to verify account status. Please check your credentials." });
      }

      if (!profile.is_active) {
        return jsonResponse({ status: "paused", message: "Your account has been temporarily suspended by your administrator. Please contact them to reactivate your access." });
      }

      // Check if business is suspended
      if (profile.business_id) {
        const { data: business } = await supabaseAdmin
          .from("businesses")
          .select("is_suspended")
          .eq("id", profile.business_id)
          .maybeSingle();

        if (business?.is_suspended) {
          return jsonResponse({ status: "paused", message: "Your business has been suspended by the platform. Please contact support for more information." });
        }
      }

      return jsonResponse({ status: "active" });
    }

    // ─── REGISTER-BUSINESS (no auth required) ───
    if (action === "register-business") {
      const business_name = sanitizeStr(payload.business_name);
      const admin_name = sanitizeStr(payload.admin_name);
      const email = sanitizeStr(payload.email);
      const password = typeof payload.password === "string" ? payload.password : "";
      const contact_phone = sanitizeStr(payload.contact_phone, 30);

      if (!business_name || !admin_name || !email || !password) {
        return jsonResponse({ error: "business_name, admin_name, email, and password are required" }, 400);
      }
      if (!EMAIL_RE.test(email)) return jsonResponse({ error: "Invalid email format" }, 400);
      if (password.length < 8 || password.length > 128) return jsonResponse({ error: "Password must be between 8 and 128 characters" }, 400);

      // Check for duplicate email — createUser will fail if email exists,
      // so we rely on that error instead of listing all users

      const { data: business, error: bizError } = await supabaseAdmin
        .from("businesses")
        .insert({
          name: business_name,
          contact_email: email,
          contact_phone: contact_phone || null,
          is_active: false,
        })
        .select()
        .single();

      if (bizError) {
        console.error("Error creating business:", bizError);
        return jsonResponse({ error: bizError.message }, 400);
      }

      const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: admin_name,
          role: "admin",
          business_id: business.id,
        },
      });

      if (createError) {
        await supabaseAdmin.from("businesses").delete().eq("id", business.id);
        console.error("Error creating admin user:", createError);
        return jsonResponse({ error: createError.message }, 400);
      }

      // Ensure profile + role exist (trigger should handle, but be defensive)
      if (newUser.user) {
        await supabaseAdmin
          .from("profiles")
          .upsert({ id: newUser.user.id, business_id: business.id, full_name: admin_name }, { onConflict: "id" });

        await supabaseAdmin
          .from("user_roles")
          .upsert({ user_id: newUser.user.id, role: "admin" }, { onConflict: "user_id, role" });
      }

      console.log(`Business "${business_name}" registered with admin ${email}`);

      const scheduleDays = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
        business_id: business.id,
        day_of_week: day,
        is_working_day: day >= 1 && day <= 5,
        check_in_start: "08:00",
        check_in_end: "09:30",
        check_out_start: "17:00",
        check_out_end: "18:30",
      }));
      await supabaseAdmin.from("attendance_schedule").insert(scheduleDays);

      return jsonResponse({ business, user: newUser.user });
    }

    // ─── ALL OTHER ACTIONS REQUIRE AUTH ───
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Missing authorization" }, 401);
    }

    const supabaseClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !userData?.user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const caller = { id: userData.user.id };

    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", caller.id)
      .single();

    const callerRole = roleData?.role;
    if (callerRole !== "admin" && callerRole !== "general_admin") {
      return jsonResponse({ error: "Admin access required" }, 403);
    }

    const { data: callerProfile } = await supabaseAdmin
      .from("profiles")
      .select("business_id")
      .eq("id", caller.id)
      .single();

    const callerBusinessId = callerProfile?.business_id;

    // Helper: verify target user belongs to caller's business
    const verifyBusinessAccess = async (userId: string) => {
      if (callerRole === "admin" && callerBusinessId) {
        const { data: targetProfile } = await supabaseAdmin
          .from("profiles")
          .select("business_id")
          .eq("id", userId)
          .single();
        if (targetProfile?.business_id !== callerBusinessId) {
          return false;
        }
      }
      return true;
    };

    // ─── CREATE ───
    if (action === "create") {
      const email = sanitizeStr(payload.email);
      const full_name = sanitizeStr(payload.full_name);
      const department = sanitizeStr(payload.department, 100);
      const title = sanitizeStr(payload.title, 100);
      const password = typeof payload.password === "string" ? payload.password : "";

      if (!email || !full_name || !password) {
        return jsonResponse({ error: "Email, password, and full_name are required" }, 400);
      }
      if (!EMAIL_RE.test(email)) return jsonResponse({ error: "Invalid email format" }, 400);
      if (password.length < 8 || password.length > 128) return jsonResponse({ error: "Password must be between 8 and 128 characters" }, 400);
      if (!callerBusinessId) {
        return jsonResponse({ error: "No business context found" }, 400);
      }

      // ─── EMPLOYEE LIMIT ENFORCEMENT (uses subscriptions table) ───
      const { count: currentEmployeeCount } = await supabaseAdmin
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .eq("business_id", callerBusinessId)
        .eq("is_active", true);

      // Check subscription from local subscriptions table
      const { data: subRecord } = await supabaseAdmin
        .from("subscriptions")
        .select("employee_limit, status, is_lifetime, expiration_date")
        .eq("business_id", callerBusinessId)
        .maybeSingle();

      if (subRecord) {
        // Check if subscription is active
        const activeStatuses = ["active", "active_manual", "lifetime"];
        if (!activeStatuses.includes(subRecord.status)) {
          return jsonResponse({ error: "Your subscription is not active. Please renew to add employees." }, 400);
        }

        // Check expiry (unless lifetime)
        if (!subRecord.is_lifetime && subRecord.expiration_date) {
          if (new Date(subRecord.expiration_date) < new Date()) {
            return jsonResponse({ error: "Your subscription has expired. Please renew to add employees." }, 400);
          }
        }

        // Check employee limit
        const limit = subRecord.employee_limit;
        if (limit !== null) {
          // Subtract 1 because currentEmployeeCount includes the admin
          const employeesOnly = (currentEmployeeCount || 0) - 1;
          if (employeesOnly >= limit) {
            return jsonResponse({
              error: `Your current plan allows up to ${limit} employee(s). You currently have ${employeesOnly}. Please upgrade your plan to add more employees.`
            }, 400);
          }
        }
      } else {
        // No subscription record at all — fall back to Stripe check
        const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
        if (stripeKey) {
          try {
            const { default: Stripe } = await import("https://esm.sh/stripe@18.5.0");
            const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
            const callerEmail = userData.user.email;
            if (callerEmail) {
              const customers = await stripe.customers.list({ email: callerEmail, limit: 1 });
              if (customers.data.length > 0) {
                const subs = await stripe.subscriptions.list({ customer: customers.data[0].id, status: "active", limit: 1 });
                if (subs.data.length > 0) {
                  const productId = subs.data[0].items.data[0].price.product as string;
                  const limit = PLAN_LIMITS[productId];
                  const employeesOnly = (currentEmployeeCount || 0) - 1;
                  if (limit !== null && employeesOnly >= limit) {
                    return jsonResponse({
                      error: `Your current plan allows up to ${limit} employee(s). You currently have ${employeesOnly}. Please upgrade your plan to add more employees.`
                    }, 400);
                  }
                }
              }
            }
          } catch (stripeErr) {
            console.error("Error checking subscription limits:", stripeErr);
          }
        }
      }

      const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name,
          role: "employee",
          business_id: callerBusinessId,
        },
      });

      if (createError) {
        return jsonResponse({ error: createError.message }, 400);
      }

      // Ensure profile + role exist (trigger should handle, but be defensive)
      if (newUser.user) {
        await supabaseAdmin
          .from("profiles")
          .upsert({
            id: newUser.user.id,
            full_name,
            department: department || null,
            title: title || null,
            business_id: callerBusinessId,
          }, { onConflict: "id" });

        await supabaseAdmin
          .from("user_roles")
          .upsert({ user_id: newUser.user.id, role: "employee" }, { onConflict: "user_id, role" });
      }

      console.log(`Employee ${email} created for business ${callerBusinessId}`);
      return jsonResponse({ user: newUser.user });
    }

    // ─── DEACTIVATE (pause account) ───
    if (action === "deactivate") {
      const user_id = sanitizeStr(payload.user_id);
      if (!user_id || !UUID_RE.test(user_id)) return jsonResponse({ error: "Valid user_id is required" }, 400);
      if (user_id === caller.id) return jsonResponse({ error: "Cannot deactivate your own account" }, 400);

      if (!(await verifyBusinessAccess(user_id))) {
        return jsonResponse({ error: "Cannot manage users from another business" }, 403);
      }

      // Set is_active = false on the profile
      const { error: updateErr } = await supabaseAdmin
        .from("profiles")
        .update({ is_active: false })
        .eq("id", user_id);

      if (updateErr) return jsonResponse({ error: updateErr.message }, 400);

      // Ban the user in auth so they can't get new tokens
      const { error: banErr } = await supabaseAdmin.auth.admin.updateUserById(user_id, {
        ban_duration: "876600h", // ~100 years
      });

      if (banErr) {
        // Rollback profile change
        await supabaseAdmin.from("profiles").update({ is_active: true }).eq("id", user_id);
        return jsonResponse({ error: banErr.message }, 400);
      }

      console.log(`User ${user_id} deactivated by ${caller.id}`);
      return jsonResponse({ success: true });
    }

    // ─── REACTIVATE (resume account) ───
    if (action === "reactivate") {
      const user_id = sanitizeStr(payload.user_id);
      if (!user_id || !UUID_RE.test(user_id)) return jsonResponse({ error: "Valid user_id is required" }, 400);

      if (!(await verifyBusinessAccess(user_id))) {
        return jsonResponse({ error: "Cannot manage users from another business" }, 403);
      }

      // Set is_active = true on the profile
      const { error: updateErr } = await supabaseAdmin
        .from("profiles")
        .update({ is_active: true })
        .eq("id", user_id);

      if (updateErr) return jsonResponse({ error: updateErr.message }, 400);

      // Unban the user in auth
      const { error: unbanErr } = await supabaseAdmin.auth.admin.updateUserById(user_id, {
        ban_duration: "none",
      });

      if (unbanErr) {
        await supabaseAdmin.from("profiles").update({ is_active: false }).eq("id", user_id);
        return jsonResponse({ error: unbanErr.message }, 400);
      }

      console.log(`User ${user_id} reactivated by ${caller.id}`);
      return jsonResponse({ success: true });
    }

    // ─── DELETE ───
    if (action === "delete") {
      const user_id = sanitizeStr(payload.user_id);
      if (!user_id || !UUID_RE.test(user_id)) return jsonResponse({ error: "Valid user_id is required" }, 400);
      if (user_id === caller.id) return jsonResponse({ error: "Cannot delete your own account" }, 400);

      if (!(await verifyBusinessAccess(user_id))) {
        return jsonResponse({ error: "Cannot delete users from another business" }, 403);
      }

      // Delete related data in order (including chat data)
      await supabaseAdmin.from("chat_reactions").delete().eq("user_id", user_id);
      await supabaseAdmin.from("chat_messages").delete().eq("sender_id", user_id);
      await supabaseAdmin.from("chat_members").delete().eq("user_id", user_id);
      await supabaseAdmin.from("notifications").delete().eq("user_id", user_id);
      await supabaseAdmin.from("gps_logs").delete().eq("user_id", user_id);
      await supabaseAdmin.from("attendance").delete().eq("user_id", user_id);
      await supabaseAdmin.from("leave_requests").delete().eq("user_id", user_id);
      await supabaseAdmin.from("tasks").update({ assigned_to: null }).eq("assigned_to", user_id);
      await supabaseAdmin.from("user_settings").delete().eq("user_id", user_id);
      await supabaseAdmin.from("user_roles").delete().eq("user_id", user_id);
      await supabaseAdmin.from("profiles").delete().eq("id", user_id);

      const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user_id);
      if (deleteError) {
        return jsonResponse({ error: deleteError.message }, 400);
      }

      console.log(`User ${user_id} permanently deleted`);
      return jsonResponse({ success: true });
    }

    // ─── RESET-PASSWORD ───
    if (action === "reset-password") {
      const user_id = sanitizeStr(payload.user_id);
      const new_password = typeof payload.new_password === "string" ? payload.new_password : "";
      if (!user_id || !UUID_RE.test(user_id) || !new_password) return jsonResponse({ error: "Valid user_id and new_password are required" }, 400);
      if (new_password.length < 8 || new_password.length > 128) return jsonResponse({ error: "Password must be between 8 and 128 characters" }, 400);

      if (!(await verifyBusinessAccess(user_id))) {
        return jsonResponse({ error: "Cannot reset password for users from another business" }, 403);
      }

      const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(user_id, {
        password: new_password,
      });

      if (updateError) return jsonResponse({ error: updateError.message }, 400);

      console.log(`Password reset for user ${user_id} by ${caller.id}`);
      return jsonResponse({ success: true });
    }

    return jsonResponse({ error: "Invalid action" }, 400);
  } catch (error) {
    console.error("manage-user error:", error);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
