import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useUnreadChatCount } from "@/hooks/useUnreadChatCount";
import {
  LayoutDashboard,
  CheckSquare,
  User,
  Clock,
  MessageSquare,
  Settings,
} from "lucide-react";

const navItems = [
  { icon: LayoutDashboard, label: "Home", path: "/employee" },
  { icon: CheckSquare, label: "Tasks", path: "/employee/tasks" },
  { icon: MessageSquare, label: "Chat", path: "/employee/chat" },
  { icon: Clock, label: "History", path: "/employee/history" },
  { icon: Settings, label: "Settings", path: "/employee/settings" },
];

export function MobileNav() {
  const location = useLocation();
  const unreadChat = useUnreadChatCount();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-xl border-t border-border safe-area-inset-bottom">
      <div className="flex items-center justify-around py-2 px-4">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "flex flex-col items-center gap-1 px-3 py-2 rounded-xl transition-all duration-200",
                isActive
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <div className="relative">
                <item.icon className={cn("h-5 w-5", isActive && "scale-110")} />
                {item.path === "/employee/chat" && unreadChat > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 h-3.5 min-w-3.5 px-0.5 rounded-full bg-destructive text-destructive-foreground text-[9px] flex items-center justify-center font-bold">
                    {unreadChat > 99 ? "99+" : unreadChat}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-medium">{item.label}</span>
              {isActive && (
                <div className="absolute -bottom-0 h-0.5 w-6 rounded-full bg-primary" />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
