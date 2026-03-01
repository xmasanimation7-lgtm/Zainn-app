# Zainn API Reference

> Complete reference for the database schema, edge functions, RLS policies, and storage buckets.

---

## Table of Contents

1. [Database Schema](#database-schema)
2. [Edge Functions](#edge-functions)
3. [RLS Policies](#rls-policies)
4. [Database Functions](#database-functions)
5. [Storage Buckets](#storage-buckets)
6. [Enums](#enums)

---

## Database Schema

### `businesses`
The root multi-tenant entity. All data is scoped to a business.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | UUID | No | `gen_random_uuid()` | Primary key |
| `name` | TEXT | No | — | Business name |
| `contact_email` | TEXT | Yes | — | Business contact email |
| `contact_phone` | TEXT | Yes | — | Business phone |
| `logo_url` | TEXT | Yes | — | URL to business logo |
| `is_active` | BOOLEAN | No | `false` | Whether business is activated (paid) |
| `is_suspended` | BOOLEAN | No | `false` | Whether business is suspended |
| `theme_config` | JSONB | Yes | `'{}'` | Per-business theme configuration |
| `created_at` | TIMESTAMPTZ | No | `now()` | When business was registered |
| `updated_at` | TIMESTAMPTZ | No | `now()` | Last update timestamp |

### `profiles`
User profile data. Created automatically by `handle_new_user()` trigger.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | UUID | No | — | User ID (matches `auth.users.id`) |
| `full_name` | TEXT | No | `''` | Display name |
| `avatar_url` | TEXT | Yes | `''` | Profile picture URL |
| `department` | TEXT | Yes | `''` | Department name |
| `title` | TEXT | Yes | `''` | Job title |
| `business_id` | UUID | Yes | — | FK → `businesses.id` |
| `is_active` | BOOLEAN | No | `true` | Whether profile is active |
| `created_at` | TIMESTAMPTZ | No | `now()` | — |
| `updated_at` | TIMESTAMPTZ | No | `now()` | — |

### `user_roles`
Stores user roles. **Never store roles in profiles or localStorage.**

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | UUID | No | `gen_random_uuid()` | Primary key |
| `user_id` | UUID | No | — | FK → `auth.users.id` |
| `role` | `app_role` | No | `'employee'` | One of: admin, employee, general_admin |

### `attendance`
Employee check-in/check-out records.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | UUID | No | `gen_random_uuid()` | Primary key |
| `user_id` | UUID | No | — | Employee user ID |
| `business_id` | UUID | Yes | — | FK → `businesses.id` |
| `check_in` | TIMESTAMPTZ | No | `now()` | Check-in time |
| `check_out` | TIMESTAMPTZ | Yes | — | Check-out time |
| `status` | TEXT | No | `'present'` | present, late, leave |
| `notes` | TEXT | Yes | `''` | Optional notes |
| `created_at` | TIMESTAMPTZ | No | `now()` | — |

### `attendance_schedule`
Working hours configuration per day of week, per business.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | UUID | No | `gen_random_uuid()` | Primary key |
| `business_id` | UUID | Yes | — | FK → `businesses.id` |
| `day_of_week` | INTEGER | No | — | 0=Sunday, 1=Monday, ..., 6=Saturday |
| `check_in_start` | TIME | No | `'08:00'` | Earliest check-in |
| `check_in_end` | TIME | No | `'09:30'` | Latest on-time check-in |
| `check_out_start` | TIME | No | `'17:00'` | Earliest check-out |
| `check_out_end` | TIME | No | `'18:30'` | Latest check-out |
| `is_working_day` | BOOLEAN | No | `true` | Whether this day is a working day |

### `tasks`
Task assignments from admins to employees.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | UUID | No | `gen_random_uuid()` | Primary key |
| `business_id` | UUID | Yes | — | FK → `businesses.id` |
| `title` | TEXT | No | — | Task title |
| `description` | TEXT | Yes | `''` | Task description (Markdown) |
| `assigned_to` | UUID | Yes | — | Employee user ID |
| `assigned_by` | UUID | Yes | — | Admin user ID |
| `status` | TEXT | No | `'pending'` | pending, in_progress, completed, cancelled |
| `priority` | TEXT | No | `'medium'` | low, medium, high, urgent |
| `due_date` | TIMESTAMPTZ | Yes | — | Task deadline |
| `completed_at` | TIMESTAMPTZ | Yes | — | When task was completed |
| `attachment_urls` | TEXT[] | Yes | `'{}'` | Array of file URLs |

### `leave_requests`
Employee leave requests with approval workflow.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | UUID | No | `gen_random_uuid()` | Primary key |
| `user_id` | UUID | No | — | Employee requesting leave |
| `business_id` | UUID | Yes | — | FK → `businesses.id` |
| `start_date` | DATE | No | — | Leave start |
| `end_date` | DATE | No | — | Leave end |
| `reason` | TEXT | Yes | — | Leave reason |
| `status` | TEXT | No | `'pending'` | pending, approved, rejected |
| `approved_by` | UUID | Yes | — | Admin who approved/rejected |
| `approved_at` | TIMESTAMPTZ | Yes | — | When decision was made |

### `notifications`
In-app notifications sent by admins or system.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | UUID | No | `gen_random_uuid()` | Primary key |
| `user_id` | UUID | No | — | Recipient user ID |
| `business_id` | UUID | Yes | — | FK → `businesses.id` |
| `title` | TEXT | No | — | Notification title |
| `message` | TEXT | No | — | Message body (supports Markdown) |
| `type` | TEXT | No | `'info'` | info, warning, success, destructive |
| `is_read` | BOOLEAN | No | `false` | Read status |
| `attachment_url` | TEXT | Yes | — | Optional file attachment |
| `related_type` | TEXT | Yes | — | Context: task, leave, etc. |
| `related_id` | UUID | Yes | — | ID of related record |

### `notification_templates`
Reusable notification templates for admins.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | UUID | No | `gen_random_uuid()` | Primary key |
| `business_id` | UUID | Yes | — | FK → `businesses.id` |
| `name` | TEXT | No | — | Template name |
| `title` | TEXT | No | — | Template title |
| `message` | TEXT | No | — | Template message body |
| `type` | TEXT | No | `'info'` | Notification type |
| `created_by` | UUID | Yes | — | Admin who created it |

### `gps_logs`
GPS location recorded during employee check-in.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | UUID | No | `gen_random_uuid()` | Primary key |
| `user_id` | UUID | No | — | Employee user ID |
| `business_id` | UUID | Yes | — | FK → `businesses.id` |
| `latitude` | NUMERIC | No | — | GPS latitude |
| `longitude` | NUMERIC | No | — | GPS longitude |
| `accuracy` | NUMERIC | Yes | — | GPS accuracy in meters |
| `recorded_at` | TIMESTAMPTZ | No | `now()` | When location was captured |

### `user_settings`
Per-user UI preferences.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | UUID | No | `gen_random_uuid()` | Primary key |
| `user_id` | UUID | No | — | User ID |
| `theme` | TEXT | No | `'light'` | light or dark |
| `layout_density` | TEXT | No | `'comfortable'` | compact, comfortable, spacious |
| `notifications_enabled` | BOOLEAN | No | `true` | — |
| `sound_enabled` | BOOLEAN | No | `true` | — |

---

## Edge Functions

### `manage-user`

**Endpoint:** `POST /functions/v1/manage-user`

#### Actions

##### `register-business` (No auth required)

Creates a new business and admin account.

**Request:**
```json
{
  "action": "register-business",
  "business_name": "Acme Corp",
  "admin_name": "John Doe",
  "email": "john@acme.com",
  "password": "securepass",
  "contact_phone": "+1234567890"
}
```

**Response (200):**
```json
{
  "business": { "id": "uuid", "name": "Acme Corp", ... },
  "user": { "id": "uuid", "email": "john@acme.com", ... }
}
```

**Behavior:**
1. Creates a `businesses` record (inactive by default)
2. Creates an auth user with `admin` role in metadata
3. `handle_new_user` trigger creates profile + role + settings
4. Updates profile with `business_id`
5. On auth user creation failure, rolls back the business record

---

##### `create` (Admin auth required)

Creates a new employee in the admin's business.

**Headers:** `Authorization: Bearer <token>`

**Request:**
```json
{
  "action": "create",
  "email": "employee@acme.com",
  "password": "temppass",
  "full_name": "Jane Smith",
  "department": "Engineering",
  "title": "Developer"
}
```

**Response (200):**
```json
{ "user": { "id": "uuid", "email": "employee@acme.com", ... } }
```

---

##### `delete` (Admin auth required)

Permanently deletes a user and all related data.

**Headers:** `Authorization: Bearer <token>`

**Request:**
```json
{
  "action": "delete",
  "user_id": "uuid-of-user-to-delete"
}
```

**Response (200):**
```json
{ "success": true }
```

**Behavior:**
1. Verifies target user belongs to the same business (unless caller is general_admin)
2. Deletes from: notifications, gps_logs, attendance, leave_requests, tasks (unassigns), user_settings, user_roles, profiles
3. Deletes auth user

---

## RLS Policies

### Policy Pattern Summary

| Table | Employee Access | Admin Access | General Admin |
|-------|----------------|--------------|---------------|
| `profiles` | View own + same business | Full CRUD in business | View all |
| `user_roles` | View own | Full CRUD | — |
| `attendance` | Insert/view own | Full CRUD in business | — |
| `attendance_schedule` | View in business | Full CRUD in business | — |
| `tasks` | View/update assigned | Full CRUD in business | — |
| `leave_requests` | Insert/view own, update pending | Full CRUD in business | — |
| `notifications` | View/update own | Full CRUD in business | — |
| `notification_templates` | — | Full CRUD in business | — |
| `gps_logs` | Insert own | View in business | — |
| `user_settings` | Insert/view/update own | — | — |
| `businesses` | View own business | — | Full CRUD |

---

## Database Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `get_user_business_id(UUID)` | UUID | Returns business_id for a user |
| `get_user_role(UUID)` | app_role | Returns the user's role |
| `has_role(UUID, app_role)` | BOOLEAN | Checks if user has specified role |
| `is_general_admin(UUID)` | BOOLEAN | Checks if user is general_admin |
| `handle_new_user()` | TRIGGER | Auto-creates profile, role, settings on signup |
| `update_updated_at_column()` | TRIGGER | Auto-updates `updated_at` timestamp |

All functions use `SECURITY DEFINER` to bypass RLS when checking roles (prevents recursive policy checks).

---

## Storage Buckets

| Bucket | Public | Purpose |
|--------|--------|---------|
| `avatars` | Yes | User profile pictures |
| `attachments` | Yes | Notification attachments |
| `task-attachments` | Yes | Task file attachments |

**Upload pattern:**
```tsx
const { data, error } = await supabase.storage
  .from("avatars")
  .upload(`${userId}/avatar.png`, file);

const url = supabase.storage
  .from("avatars")
  .getPublicUrl(`${userId}/avatar.png`).data.publicUrl;
```

---

## Enums

### `app_role`

```sql
CREATE TYPE public.app_role AS ENUM ('admin', 'employee', 'general_admin');
```

| Value | Description |
|-------|-------------|
| `admin` | Business administrator |
| `employee` | Regular employee |
| `general_admin` | Platform-wide administrator |
