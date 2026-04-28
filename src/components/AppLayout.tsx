import { NavLink, Outlet } from "react-router-dom";
import { Briefcase, Settings as SettingsIcon, Wand2 } from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { to: "/", label: "Job Feed", icon: Briefcase, end: true },
  { to: "/tailor", label: "Tailor", icon: Wand2, end: false },
  { to: "/settings", label: "Settings", icon: SettingsIcon, end: true },
];

export default function AppLayout() {
  return (
    <div className="min-h-screen flex w-full bg-background">
      <aside className="hidden md:flex w-60 flex-col border-r border-sidebar-border bg-sidebar">
        <div className="h-16 flex items-center px-6 border-b border-sidebar-border">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-md bg-primary flex items-center justify-center text-primary-foreground font-bold text-sm">
              IQ
            </div>
            <div>
              <div className="text-sm font-semibold text-sidebar-foreground leading-tight">Digital IQ</div>
              <div className="text-[11px] text-muted-foreground leading-tight">Career Agent</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/60"
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-sidebar-border text-[11px] text-muted-foreground">
          Single-user workspace
        </div>
      </aside>

      <main className="flex-1 min-w-0 flex flex-col">
        <Outlet />
      </main>
    </div>
  );
}
