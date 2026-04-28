import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { Briefcase, Settings as SettingsIcon, Wand2, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import SearchFiltersPanel from "@/components/SearchFiltersPanel";

const navItems = [
  { to: "/", label: "Job Feed", icon: Briefcase, end: true },
  { to: "/tailor", label: "Tailor", icon: Wand2, end: false },
  { to: "/settings", label: "Settings", icon: SettingsIcon, end: true },
];

function SidebarContents() {
  return (
    <>
      <div className="h-16 flex items-center px-6 border-b border-sidebar-border shrink-0">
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
      <nav className="p-3 space-y-1 shrink-0">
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
      <div className="border-t border-sidebar-border flex-1 overflow-y-auto">
        <SearchFiltersPanel />
      </div>
    </>
  );
}

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex w-full bg-background">
      <aside className="hidden md:flex w-72 flex-col border-r border-sidebar-border bg-sidebar">
        <SidebarContents />
      </aside>

      <main className="flex-1 min-w-0 flex flex-col">
        <div className="md:hidden flex items-center h-14 px-3 border-b border-border">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-72 bg-sidebar flex flex-col">
              <SidebarContents />
            </SheetContent>
          </Sheet>
          <div className="ml-2 text-sm font-semibold">Digital IQ</div>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
