# Zainn Developer Guide

> **Last updated:** February 2026

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Folder Structure](#folder-structure)
3. [Tech Stack](#tech-stack)
4. [Roles & Authentication](#roles--authentication)
5. [Multi-Tenancy & Data Isolation](#multi-tenancy--data-isolation)
6. [Design System](#design-system)
7. [How-To Guides](#how-to-guides)
8. [Edge Functions](#edge-functions)
9. [Development Phases](#development-phases)

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────┐
│                   FRONTEND (React + Vite)            │
│                                                      │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────┐   │
│  │ General  │  │ Business │  │    Employee       │   │
│  │  Admin   │  │  /admin  │  │   (Mobile-first)  │   │
│  │ /platform│  │          │  │   /employee       │   │
│  └────┬─────┘  └────┬─────┘  └────────┬──────────┘   │
│       │              │                │              │
│       └──────────────┼────────────────┘              │
│                      │                               │
│              ┌───────┴────────┐                      │
│              │  AuthProvider   │                      │
│              │  SettingsProvider│                     │
│              └───────┬────────┘                      │
└──────────────────────┼───────────────────────────────┘
                       │
               ┌───────┴────────┐
               │  Supabase SDK  │
               └───────┬────────┘
                       │
┌──────────────────────┼───────────────────────────────┐
│              BACKEND (Lovable Cloud)                 │
│                                                      │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────┐  │
│  │  PostgreSQL  │  │ Edge Functions│  │  Storage   │  │
│  │  + RLS       │  │ (manage-user) │  │  (avatars) │  │
│  └─────────────┘  └──────────────┘  └────────────┘  │
└──────────────────────────────────────────────────────┘
```

## Folder Structure

```
src/
├── App.tsx                    # Root component with routing & role-based guards
├── main.tsx                   # Entry point
├── index.css                  # Design system tokens (HSL colors, gradients, shadows)
│
├── lib/
│   ├── auth.tsx               # AuthProvider — manages session, role, businessId
│   ├── settings.tsx           # SettingsProvider — theme, density, notifications
│   └── utils.ts               # Utility functions (cn, etc.)
│
├── integrations/supabase/
│   ├── client.ts              # ⚠️ AUTO-GENERATED — do NOT edit
│   └── types.ts               # ⚠️ AUTO-GENERATED — do NOT edit
│
├── components/
│   ├── layout/
│   │   ├── AdminLayout.tsx    # Desktop sidebar layout for Business Admins
│   │   ├── AdminSidebar.tsx   # Business Admin sidebar navigation
│   │   ├── GeneralAdminLayout.tsx  # Layout for Platform Owner
│   │   ├── GeneralAdminSidebar.tsx # Platform Owner sidebar
│   │   ├── MobileLayout.tsx   # Bottom-nav layout for Employees
│   │   └── MobileNav.tsx      # Employee bottom navigation bar
│   └── ui/                    # Reusable UI components (shadcn + custom)
│       ├── CustomAvatar.tsx   # Avatar with fallback initials
│       ├── CustomBadge.tsx    # StatusBadge, PriorityBadge
│       ├── StatCard.tsx       # Dashboard statistic card
│       ├── FileUploader.tsx   # File upload component
│       ├── LoadingSpinner.tsx # Loading states
│       ├── MarkdownRenderer.tsx # Renders markdown in notifications
│       ├── RichTextEditor.tsx # Rich text editor for notifications
│       └── ... (shadcn components)
│
├── pages/
│   ├── Auth.tsx               # Login page
│   ├── RegisterBusiness.tsx   # Business registration (public)
│   ├── Splash.tsx             # Landing page
│   │
│   ├── general-admin/         # Platform Owner pages (/platform/*)
│   │   ├── Dashboard.tsx      # Global stats across all businesses
│   │   ├── Businesses.tsx     # Manage businesses (activate/suspend)
│   │   └── Settings.tsx       # Platform settings
│   │
│   ├── admin/                 # Business Admin pages (/admin/*)
│   │   ├── Dashboard.tsx      # Business-level stats + real-time updates
│   │   ├── Employees.tsx      # Create/manage employees
│   │   ├── Tasks.tsx          # Assign & track tasks
│   │   ├── Attendance.tsx     # View employee attendance
│   │   ├── AttendanceSchedule.tsx # Configure work schedule
│   │   ├── LeaveRequests.tsx  # Approve/reject leave
│   │   ├── Notifications.tsx  # Send notifications with templates
│   │   ├── EmployeeProfile.tsx # Individual employee detail
│   │   └── Settings.tsx       # Business admin settings
│   │
│   └── employee/              # Employee pages (/employee/*)
│       ├── Dashboard.tsx      # Check-in/out, pending tasks
│       ├── Tasks.tsx          # View assigned tasks
│       ├── Profile.tsx        # Personal profile
│       ├── History.tsx        # Attendance history
│       ├── Notifications.tsx  # View notifications
│       └── Settings.tsx       # Personal settings
│
├── hooks/
│   ├── use-mobile.tsx         # Mobile detection hook
│   └── use-toast.ts           # Toast notification hook
│
└── assets/
    └── zainn-logo.png         # Brand logo

supabase/
├── config.toml                # ⚠️ AUTO-GENERATED — do NOT edit
├── migrations/                # ⚠️ AUTO-GENERATED — do NOT edit
└── functions/
    └── manage-user/
        └── index.ts           # Edge function for admin operations
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 18 + TypeScript |
| Build | Vite |
| Styling | Tailwind CSS + shadcn/ui |
| Routing | React Router v6 |
| State | React Context (Auth, Settings) + TanStack Query |
| Backend | Lovable Cloud (Supabase) |
| Auth | Supabase Auth (email/password) |
| Database | PostgreSQL with Row Level Security |
| Edge Functions | Deno (Supabase Edge Functions) |
| Storage | Supabase Storage (avatars, attachments) |

## Roles & Authentication

### Three roles (stored in `user_roles` table):

| Role | Route Prefix | Purpose |
|------|-------------|---------|
| `general_admin` | `/platform` | Platform owner — sees all businesses |
| `admin` | `/admin` | Business admin — manages their business |
| `employee` | `/employee` | Employee — mobile-first experience |

### How role-based routing works:

```tsx
// In App.tsx — ProtectedRoute component
<ProtectedRoute requiredRole="admin">
  <AdminDashboard />
</ProtectedRoute>
```

The `ProtectedRoute` component:
1. Checks if user is authenticated → redirects to `/auth` if not
2. Checks if user has the required role → redirects to their role's home if not

### How to add a new role:

1. **Database:** Add the role to the `app_role` enum via migration:
   ```sql
   ALTER TYPE public.app_role ADD VALUE 'new_role';
   ```
2. **Auth context:** Update `AppRole` type in `src/lib/auth.tsx`
3. **Routing:** Add new route prefix and pages in `src/App.tsx`
4. **Layout:** Create a new layout component in `src/components/layout/`
5. **Pages:** Create new page folder in `src/pages/new-role/`

## Multi-Tenancy & Data Isolation

### How it works:

Every data table has a `business_id` column. Row Level Security (RLS) policies ensure users can only access data belonging to their business.

### Key helper functions (defined in database):

```sql
-- Returns the business_id for a given user
get_user_business_id(user_id UUID) → UUID

-- Returns the role for a given user
get_user_role(user_id UUID) → app_role

-- Checks if user has a specific role
has_role(user_id UUID, role app_role) → BOOLEAN

-- Checks if user is a general_admin
is_general_admin(user_id UUID) → BOOLEAN
```

### RLS pattern used across all tables:

```sql
-- Employees see only their own data within their business
CREATE POLICY "Users can view own data"
ON public.some_table FOR SELECT
USING (
  user_id = auth.uid()
  AND business_id = get_user_business_id(auth.uid())
);

-- Admins see all data within their business
CREATE POLICY "Admins can manage data in own business"
ON public.some_table FOR ALL
USING (
  has_role(auth.uid(), 'admin')
  AND business_id = get_user_business_id(auth.uid())
);

-- General admins see everything
CREATE POLICY "General admins can view all"
ON public.some_table FOR SELECT
USING (is_general_admin(auth.uid()));
```

### How to add a new data table:

1. Create the table with a `business_id` column
2. Add RLS policies using the helper functions above
3. Add a foreign key to `businesses(id)` if needed
4. The `business_id` is automatically available from `useAuth().businessId` in the frontend

## Design System

### Color tokens (defined in `src/index.css`):

All colors use **HSL format** and are referenced via CSS variables:

| Token | Purpose | Usage |
|-------|---------|-------|
| `--primary` | Deep teal — main CTA | `bg-primary text-primary-foreground` |
| `--accent` | Warm coral — highlights | `bg-accent text-accent-foreground` |
| `--success` | Green — positive states | `text-success bg-success/10` |
| `--warning` | Orange — caution states | `text-warning bg-warning/10` |
| `--destructive` | Red — errors/danger | `text-destructive` |
| `--info` | Blue — informational | `text-info bg-info/10` |
| `--muted` | Gray — secondary content | `text-muted-foreground` |

### Gradient classes:

```css
.gradient-primary  → Teal gradient (buttons, CTAs)
.gradient-hero     → Navy-to-teal (hero sections, check-in card)
.glass-card        → Frosted glass effect
.shadow-glow       → Teal glow effect
```

### Animation classes:

```css
.animate-fade-in       → Opacity fade (page loads)
.animate-slide-up      → Slide from bottom (forms, cards)
.animate-slide-in-left → Slide from left (sidebars)
.animate-scale-in      → Scale from 95% (popups)
.animate-pulse-soft    → Gentle opacity pulse
```

### How to change brand colors:

1. Open `src/index.css`
2. Modify the HSL values under `:root` (light mode) and `.dark` (dark mode)
3. Key variables: `--primary`, `--accent`, `--sidebar-background`
4. The `--gradient-hero` and `--gradient-primary` should match your primary color

### How to change the font:

1. In `src/index.css`, change the `@import url(...)` to your font
2. Update the `font-family` in the `body` and heading rules (lines ~154-160)

## How-To Guides

### Add a new page

1. Create the page component in the appropriate folder:
   - `src/pages/admin/NewPage.tsx` for admin pages
   - `src/pages/employee/NewPage.tsx` for employee pages
2. Wrap content in the correct layout:
   ```tsx
   import { AdminLayout } from "@/components/layout/AdminLayout";
   
   export default function NewPage() {
     return (
       <AdminLayout>
         <h1>New Page</h1>
       </AdminLayout>
     );
   }
   ```
3. Add route in `src/App.tsx`:
   ```tsx
   <Route path="/admin/new-page" element={
     <ProtectedRoute requiredRole="admin"><NewPage /></ProtectedRoute>
   } />
   ```
4. Add sidebar link in `src/components/layout/AdminSidebar.tsx`:
   ```tsx
   { icon: SomeIcon, label: "New Page", path: "/admin/new-page" }
   ```

### Add a new database table

1. Use Lovable's migration tool with SQL:
   ```sql
   CREATE TABLE public.my_table (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     business_id UUID REFERENCES businesses(id),
     user_id UUID NOT NULL,
     -- your columns here
     created_at TIMESTAMPTZ DEFAULT now()
   );
   
   ALTER TABLE public.my_table ENABLE ROW LEVEL SECURITY;
   
   CREATE POLICY "Users can view own data"
   ON public.my_table FOR SELECT
   USING (user_id = auth.uid() AND business_id = get_user_business_id(auth.uid()));
   ```

### Add a sidebar nav item

Edit the `navItems` array in the relevant sidebar component:
- `src/components/layout/AdminSidebar.tsx` — for business admins
- `src/components/layout/GeneralAdminSidebar.tsx` — for platform owners
- `src/components/layout/MobileNav.tsx` — for employees (bottom nav)

```tsx
const navItems = [
  // ... existing items
  { icon: YourIcon, label: "Your Label", path: "/admin/your-path" },
];
```

### Create a new employee (from admin)

The admin uses the Employees page (`/admin/employees`) which calls the `manage-user` edge function:

```tsx
await supabase.functions.invoke("manage-user", {
  body: {
    action: "create",
    email: "employee@company.com",
    password: "temp-password",
    full_name: "John Doe",
    department: "Engineering",
    title: "Developer",
  },
});
```

### Add a new notification type

Notifications are stored in the `notifications` table. To send one:

```tsx
await supabase.from("notifications").insert({
  user_id: targetUserId,
  business_id: businessId,
  title: "Notification Title",
  message: "**Bold** and _italic_ supported via Markdown",
  type: "info", // info | warning | success | destructive
  related_type: "task", // optional context
  related_id: taskId,   // optional linked record
});
```

### Modify the theme (light/dark)

Theme toggle is in each Settings page. The system:
1. Saves preference to `user_settings` table
2. Applies the `light` or `dark` class to `<html>`
3. CSS variables in `index.css` switch automatically

## Edge Functions

### `manage-user` (supabase/functions/manage-user/index.ts)

Handles privileged user operations that require the service role key.

| Action | Auth Required | Description |
|--------|:------------:|-------------|
| `register-business` | ❌ | Creates business + admin account (public endpoint) |
| `create` | ✅ Admin | Creates an employee in the admin's business |
| `delete` | ✅ Admin | Permanently deletes a user and all related data |

**Request format:**
```json
{
  "action": "create",
  "email": "...",
  "password": "...",
  "full_name": "..."
}
```

### How to add a new edge function action:

1. Open `supabase/functions/manage-user/index.ts`
2. Add a new `if (action === "your-action")` block after the auth checks
3. The function will auto-deploy when you save

### How to create a separate edge function:

1. Create folder: `supabase/functions/your-function/`
2. Create `index.ts` with:
   ```ts
   import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
   
   const corsHeaders = {
     "Access-Control-Allow-Origin": "*",
     "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
   };
   
   Deno.serve(async (req) => {
     if (req.method === "OPTIONS") {
       return new Response("ok", { headers: corsHeaders });
     }
     // Your logic here
   });
   ```
3. Call from frontend: `supabase.functions.invoke("your-function", { body: {...} })`

## Development Phases

| Phase | Status | Description |
|-------|--------|-------------|
| 1. Multi-tenancy Foundation | ✅ Complete | Business isolation, roles, RLS |
| 2. Per-business Theming | 🔲 Next | Custom colors/logo per business |
| 3. Real-time Chat | 🔲 Planned | Employee ↔ Admin messaging |
| 4. Stripe Integration | 🔲 Last | Payment for business activation |

---

## Important Notes

- **Never edit** `src/integrations/supabase/client.ts` or `types.ts` — they auto-regenerate
- **Never edit** `supabase/config.toml` or `.env` — managed by Lovable Cloud
- **Never edit** `supabase/migrations/` — managed by migration tool
- All colors must use **HSL** format and semantic tokens from `index.css`
- Store roles in `user_roles` table, **never** in profiles or localStorage
