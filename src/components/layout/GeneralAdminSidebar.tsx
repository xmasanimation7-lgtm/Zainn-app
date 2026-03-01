import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { useUnreadChatCount } from "@/hooks/useUnreadChatCount";
import { Avatar } from "@/components/ui/CustomAvatar";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  Building2,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Shield,
  MessageSquare,
  Bell,
  CreditCard,
} from "lucide-react";
import zainnLogo from "@/assets/zainn-logo.png";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/platform" },
  { icon: Building2, label: "Businesses", path: "/platform/businesses" },
  { icon: CreditCard, label: "Subscriptions", path: "/platform/subscriptions" },
  { icon: Bell, label: "Notifications", path: "/platform/notifications" },
  { icon: MessageSquare, label: "Chat", path: "/platform/chat" },
  { icon: Settings, label: "Settings", path: "/platform/settings" },
];

export function GeneralAdminSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const { user, signOut } = useAuth();
  const unreadChat = useUnreadChatCount();

  return (
    <aside
      className={cn(
        "fixed top-0 left-0 z-40 flex h-screen flex-col bg-sidebar text-sidebar-foreground transition-all duration-300 border-r border-sidebar-border",
        collapsed ? "w-20" : "w-64"
      )}
    >
      {/* Logo */}
      <div className="flex h-16 items-center justify-between px-4 border-b border-sidebar-border shrink-0">
        {!collapsed && (
          <Link to="/platform" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg overflow-hidden bg-white/10 shrink-0">
              <img src={zainnLogo} alt="Zainn" className="h-full w-full object-contain" />
            </div>
            <div>
              <span className="text-xl font-bold">Zainn</span>
              <span className="text-xs text-sidebar-foreground/60 block -mt-1">Platform</span>
            </div>
          </Link>
        )}
        {collapsed && (
          <div className="mx-auto h-8 w-8 rounded-lg overflow-hidden bg-white/10">
            <img src={zainnLogo} alt="Zainn" className="h-full w-full object-contain" />
          </div>
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setCollapsed(!collapsed)}
          className="text-sidebar-foreground hover:bg-sidebar-accent shrink-0"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </Button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 p-4 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 group",
                isActive
                  ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-glow"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground hover:translate-x-1"
              )}
            >
              <div className="relative shrink-0">
                <item.icon className={cn("h-5 w-5 transition-transform duration-200 group-hover:scale-110", collapsed && "mx-auto")} />
                {item.path === "/platform/chat" && unreadChat > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 h-4 min-w-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] flex items-center justify-center font-bold animate-pulse">
                    {unreadChat > 99 ? "99+" : unreadChat}
                  </span>
                )}
              </div>
              {!collapsed && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* User Section */}
      <div className="border-t border-sidebar-border p-4 shrink-0">
        <div className={cn("flex items-center gap-3", collapsed && "justify-center")}>
          <Avatar size="md" fallback={user?.email || "GA"} />
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-sidebar-primary" />
                <p className="text-sm font-medium truncate">Platform Admin</p>
              </div>
              <p className="text-xs text-sidebar-foreground/60 truncate">{user?.email}</p>
            </div>
          )}
        </div>
        <Button
          variant="ghost"
          onClick={signOut}
          className={cn(
            "mt-3 w-full justify-start text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-destructive",
            collapsed && "justify-center"
          )}
        >
          <LogOut className="h-4 w-4" />
          {!collapsed && <span className="ml-2">Logout</span>}
        </Button>
      </div>
    </aside>
  );
}
