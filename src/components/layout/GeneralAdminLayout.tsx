import { ReactNode } from "react";
import { GeneralAdminSidebar } from "./GeneralAdminSidebar";

interface GeneralAdminLayoutProps {
  children: ReactNode;
}

export function GeneralAdminLayout({ children }: GeneralAdminLayoutProps) {
  return (
    <div className="flex min-h-screen bg-background">
      <GeneralAdminSidebar />
      {/* Offset for fixed sidebar - matches sidebar width */}
      <div className="ml-64 flex-1 transition-all duration-300">
        <main className="h-screen overflow-y-auto">
          <div className="container py-6 px-4 md:px-8 max-w-7xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
