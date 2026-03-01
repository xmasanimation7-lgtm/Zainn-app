/**
 * App.tsx — Root application component
 * 
 * HOW TO ADD A NEW PAGE:
 * 1. Create your page component in src/pages/<role>/YourPage.tsx
 * 2. Import it below with the other page imports
 * 3. Add a <Route> inside AppRoutes, wrapped in <ProtectedRoute requiredRole="...">
 * 4. Add a nav link in the corresponding sidebar/nav component
 * 
 * HOW TO ADD A NEW ROLE:
 * 1. Add the role to the app_role enum in the database
 * 2. Update the AppRole type below
 * 3. Add a case in getRoleHome() for the new role's landing route
 * 4. Create pages + layout for the new role
 */
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/lib/auth";
import { SettingsProvider } from "@/lib/settings";
import { BusinessThemeProvider } from "@/lib/businessTheme";
import { useNotificationSound } from "@/hooks/useNotificationSound";
import { LoadingScreen } from "@/components/ui/LoadingSpinner";

// Pages
import Splash from "./pages/Splash";
import Auth from "./pages/Auth";
import RegisterBusiness from "./pages/RegisterBusiness";
import NotFound from "./pages/NotFound";
import ResetPassword from "./pages/ResetPassword";

// Admin Pages
import AdminDashboard from "./pages/admin/Dashboard";
import Employees from "./pages/admin/Employees";
import AdminTasks from "./pages/admin/Tasks";
import Attendance from "./pages/admin/Attendance";
import AttendanceSchedule from "./pages/admin/AttendanceSchedule";
import LeaveRequests from "./pages/admin/LeaveRequests";
import AdminSettings from "./pages/admin/Settings";
import AdminNotifications from "./pages/admin/Notifications";
import AdminEmployeeProfile from "./pages/admin/EmployeeProfile";
import AdminChat from "./pages/admin/Chat";
import AdminSubscription from "./pages/admin/Subscription";

// Employee Pages
import EmployeeDashboard from "./pages/employee/Dashboard";
import EmployeeTasks from "./pages/employee/Tasks";
import EmployeeProfile from "./pages/employee/Profile";
import EmployeeHistory from "./pages/employee/History";
import EmployeeSettings from "./pages/employee/Settings";
import EmployeeNotifications from "./pages/employee/Notifications";
import EmployeeChat from "./pages/employee/Chat";

// General Admin Pages
import GeneralAdminDashboard from "./pages/general-admin/Dashboard";
import GeneralAdminBusinesses from "./pages/general-admin/Businesses";
import GeneralAdminSettings from "./pages/general-admin/Settings";
import GeneralAdminChat from "./pages/general-admin/Chat";
import GeneralAdminNotifications from "./pages/general-admin/Notifications";
import GeneralAdminSubscriptions from "./pages/general-admin/Subscriptions";

const queryClient = new QueryClient();

/** Supported roles — must match the app_role enum in the database */
type AppRole = 'admin' | 'employee' | 'general_admin';

/** Maps each role to its default landing route */
function getRoleHome(role: AppRole | null): string {
  switch (role) {
    case 'general_admin': return '/platform';
    case 'admin': return '/admin';
    case 'employee': return '/employee';
    default: return '/auth';
  }
}

/**
 * ProtectedRoute — Guards routes by authentication and role.
 * 
 * Usage:
 *   <ProtectedRoute requiredRole="admin">
 *     <AdminPage />
 *   </ProtectedRoute>
 * 
 * - If not logged in → redirects to /auth
 * - If wrong role → redirects to that role's home page
 * - requiredRole can be a single role or an array of allowed roles
 */
function ProtectedRoute({ 
  children, 
  requiredRole 
}: { 
  children: React.ReactNode; 
  requiredRole?: AppRole | AppRole[];
}) {
  const { user, role, loading } = useAuth();

  if (loading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (requiredRole) {
    const allowed = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
    if (role && !allowed.includes(role)) {
      return <Navigate to={getRoleHome(role)} replace />;
    }
  }

  return <>{children}</>;
}

function AppRoutes() {
  const { user, role, loading } = useAuth();
  useNotificationSound();

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<Splash />} />
      <Route path="/auth" element={user ? <Navigate to={getRoleHome(role)} replace /> : <Auth />} />
      <Route path="/register" element={user ? <Navigate to={getRoleHome(role)} replace /> : <RegisterBusiness />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* General Admin (Platform Owner) Routes */}
      <Route path="/platform" element={<ProtectedRoute requiredRole="general_admin"><GeneralAdminDashboard /></ProtectedRoute>} />
      <Route path="/platform/businesses" element={<ProtectedRoute requiredRole="general_admin"><GeneralAdminBusinesses /></ProtectedRoute>} />
      <Route path="/platform/subscriptions" element={<ProtectedRoute requiredRole="general_admin"><GeneralAdminSubscriptions /></ProtectedRoute>} />
      <Route path="/platform/settings" element={<ProtectedRoute requiredRole="general_admin"><GeneralAdminSettings /></ProtectedRoute>} />
      <Route path="/platform/notifications" element={<ProtectedRoute requiredRole="general_admin"><GeneralAdminNotifications /></ProtectedRoute>} />
      <Route path="/platform/chat" element={<ProtectedRoute requiredRole="general_admin"><GeneralAdminChat /></ProtectedRoute>} />

      {/* Business Admin Routes */}
      <Route path="/admin" element={<ProtectedRoute requiredRole="admin"><AdminDashboard /></ProtectedRoute>} />
      <Route path="/admin/employees" element={<ProtectedRoute requiredRole="admin"><Employees /></ProtectedRoute>} />
      <Route path="/admin/tasks" element={<ProtectedRoute requiredRole="admin"><AdminTasks /></ProtectedRoute>} />
      <Route path="/admin/attendance" element={<ProtectedRoute requiredRole="admin"><Attendance /></ProtectedRoute>} />
      <Route path="/admin/attendance-schedule" element={<ProtectedRoute requiredRole="admin"><AttendanceSchedule /></ProtectedRoute>} />
      <Route path="/admin/leave-requests" element={<ProtectedRoute requiredRole="admin"><LeaveRequests /></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute requiredRole="admin"><AdminSettings /></ProtectedRoute>} />
      <Route path="/admin/notifications" element={<ProtectedRoute requiredRole="admin"><AdminNotifications /></ProtectedRoute>} />
      <Route path="/admin/chat" element={<ProtectedRoute requiredRole="admin"><AdminChat /></ProtectedRoute>} />
      <Route path="/admin/employee/:id" element={<ProtectedRoute requiredRole="admin"><AdminEmployeeProfile /></ProtectedRoute>} />
      <Route path="/admin/subscription" element={<ProtectedRoute requiredRole="admin"><AdminSubscription /></ProtectedRoute>} />

      {/* Employee Routes */}
      <Route path="/employee" element={<ProtectedRoute requiredRole="employee"><EmployeeDashboard /></ProtectedRoute>} />
      <Route path="/employee/tasks" element={<ProtectedRoute requiredRole="employee"><EmployeeTasks /></ProtectedRoute>} />
      <Route path="/employee/profile" element={<ProtectedRoute requiredRole="employee"><EmployeeProfile /></ProtectedRoute>} />
      <Route path="/employee/history" element={<ProtectedRoute requiredRole="employee"><EmployeeHistory /></ProtectedRoute>} />
      <Route path="/employee/settings" element={<ProtectedRoute requiredRole="employee"><EmployeeSettings /></ProtectedRoute>} />
      <Route path="/employee/notifications" element={<ProtectedRoute requiredRole="employee"><EmployeeNotifications /></ProtectedRoute>} />
      <Route path="/employee/chat" element={<ProtectedRoute requiredRole="employee"><EmployeeChat /></ProtectedRoute>} />

      {/* Catch-all */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <SettingsProvider>
          <BusinessThemeProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </BusinessThemeProvider>
        </SettingsProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
