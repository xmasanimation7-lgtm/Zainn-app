# Zainn Platform — Admin User Guide

> A guide for Business Admins and Platform Owners on using the Zainn HR platform.

---

## Table of Contents

1. [Getting Started](#getting-started)
2. [For Platform Owners (General Admin)](#for-platform-owners)
3. [For Business Admins](#for-business-admins)
4. [For Employees](#for-employees)
5. [FAQ](#faq)

---

## Getting Started

### Registering a New Business

1. Go to the **Register** page (`/register`)
2. Fill in:
   - **Business Name** — your company name
   - **Your Full Name** — the admin's name
   - **Business Email** — this will be your login email
   - **Password** — minimum 6 characters
   - **Contact Phone** — optional
3. Click **Register Business**
4. You'll be redirected to the login page
5. Log in with your email and password

> **Note:** Your business starts as **inactive** (pending payment activation — coming soon). A Platform Owner can manually activate it.

### Logging In

1. Go to the **Login** page (`/auth`)
2. Enter your email and password
3. You'll be automatically redirected to the correct dashboard based on your role

---

## For Platform Owners

*Route: `/platform`*

You manage the entire Zainn platform and see all businesses.

### Dashboard (`/platform`)

- **Total Businesses** — all registered businesses
- **Active Businesses** — businesses that are paid and operational
- **Suspended** — businesses you've suspended
- **Total Users** — all users across all businesses
- Shows a list of all businesses with their status

### Managing Businesses (`/platform/businesses`)

From this page you can:
- **View** all registered businesses
- **Activate** a business (enable it after payment)
- **Suspend** a business (temporarily block access)
- **Unsuspend** a business (restore access)

### Platform Settings (`/platform/settings`)

- Toggle **light/dark mode**
- Adjust **layout density** (compact, comfortable, spacious)
- Manage notification and sound preferences

---

## For Business Admins

*Route: `/admin`*

You manage your own business — employees, tasks, attendance, and leave.

### Dashboard (`/admin`)

Real-time overview showing:
- **Total Employees** in your business
- **Active/Completed Tasks** count
- **Weekly Attendance Rate** (%)
- **Today's Attendance** — present, late, absent, on leave
- **Pending Leave Requests** — with quick review links
- **Recent Tasks** and **Recent Attendance** lists

The dashboard updates in real-time when employees check in or tasks change.

### Managing Employees (`/admin/employees`)

#### Adding a New Employee
1. Click **Add Employee**
2. Fill in:
   - **Full Name** (required)
   - **Email** (required — this is their login)
   - **Password** (required — temporary password)
   - **Department** (optional)
   - **Title** (optional)
3. Click **Create**

The employee can immediately log in with their email and password. No email verification needed.

#### Viewing Employee Details
- Click on any employee row to see their full profile
- View their attendance history, tasks, and leave records

#### Removing an Employee
- Click the **Delete** button on an employee
- This permanently deletes the employee and all their data (attendance, tasks, etc.)
- **This cannot be undone**

### Task Management (`/admin/tasks`)

#### Creating a Task
1. Click **New Task**
2. Fill in:
   - **Title** (required)
   - **Description** (optional — supports Markdown)
   - **Assign To** — select an employee
   - **Priority** — Low, Medium, High, Urgent
   - **Due Date** (optional)
   - **Attachments** (optional)
3. Click **Create Task**

#### Task Statuses
| Status | Meaning |
|--------|---------|
| Pending | Task created, not started |
| In Progress | Employee is working on it |
| Completed | Employee marked it done |
| Cancelled | Admin cancelled the task |

### Attendance (`/admin/attendance`)

- View all employee check-in/check-out records
- Filter by date range
- See status: **Present**, **Late**, or **Leave**
- Late status is automatically determined by the attendance schedule

### Attendance Schedule (`/admin/attendance-schedule`)

Configure working hours for each day of the week:
- **Check-in window**: e.g., 8:00 AM — 9:30 AM
- **Check-out window**: e.g., 5:00 PM — 6:30 PM
- **Working day toggle**: mark days as working or off

Employees who check in after the check-in window ends are automatically marked as **Late**.

### Leave Requests (`/admin/leave-requests`)

- View all leave requests from employees
- **Approve** or **Reject** pending requests
- See leave reason, dates, and employee info

### Notifications (`/admin/notifications`)

#### Sending Notifications
1. Click **Send Notification**
2. Choose recipients (individual or all employees)
3. Write **Title** and **Message** (supports Markdown: **bold**, *italic*, links)
4. Select notification type: Info, Warning, Success
5. Optionally attach files
6. Click **Send**

#### Notification Templates
- Create reusable templates for common messages
- Templates save the title, message, and type
- Use them for quick sending

### Settings (`/admin/settings`)

- **Theme**: Switch between light and dark mode
- **Layout Density**: Compact, Comfortable, or Spacious
- **Notifications**: Enable/disable in-app notifications
- **Sounds**: Enable/disable notification sounds

---

## For Employees

*Route: `/employee` — Optimized for mobile phones*

### Dashboard (`/employee`)

#### Check In/Out
1. The dashboard shows today's date and time
2. Tap **Check In** to record your arrival
   - GPS location is recorded if permission is granted
   - If you check in after the scheduled window, you'll be marked **Late**
3. After checking in, tap **Check Out** when leaving

#### Request Leave
1. Tap **Request Leave** (visible before checking in)
2. Fill in start date, end date, and optional reason
3. Submit — your admin will receive a notification

#### View Tasks
- See your pending and in-progress tasks
- Tap any task to view full details

### Tasks (`/employee/tasks`)

- View all tasks assigned to you
- Update task status (In Progress, Completed)
- Add notes to tasks
- View attachments

### Attendance History (`/employee/history`)

- View your past check-in/check-out records
- See your attendance status for each day

### Profile (`/employee/profile`)

- View and update your profile information
- Change avatar, department, title

### Notifications (`/employee/notifications`)

- View messages from your admin
- Notifications marked with type (Info, Warning, Success)
- Supports Markdown formatting

### Settings (`/employee/settings`)

- Toggle dark/light mode
- Adjust notification preferences

---

## FAQ

**Q: Can an employee sign up on their own?**
A: No. Only Business Admins can create employee accounts.

**Q: How do I change an employee's password?**
A: Currently, password reset must be done through the backend. Contact platform support.

**Q: What happens if my business is suspended?**
A: All users in the business lose access until a Platform Owner unsuspends it.

**Q: Can employees see each other's attendance?**
A: No. Employees can only see their own data. Admins see everyone in their business.

**Q: How do I become a General Admin?**
A: The `general_admin` role must be manually assigned in the database by a platform administrator.

**Q: Is the mobile app separate?**
A: No. The employee interface is a responsive web app optimized for mobile browsers. No app store download needed.
