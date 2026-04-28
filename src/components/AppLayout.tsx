import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { Briefcase, Settings as SettingsIcon, Wand2, Menu, FileText, Lock, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { lockApp } from "./PinGate";

const navItems = [
  { to: "/", label: "Job Feed", icon: Briefcase, end: true },
  { to: "/tailor", label: "Tailor Resume", icon: Wand2, end: false },
  { to: "/settings", label: "Settings", icon: SettingsIcon, end: true },
];

const COLLAPSE_KEY = "jobtailor.sidebar.collapsed";

function SidebarContents({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const [newCount, setNewCount] = useState<number>(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const { count } = await supabase
        .from("jobs")
        .select("id", { count: "exact", head: true })
        .eq("status", "new");
      if (active) setNewCount(count ?? 0);
    };
    load();
    const channel = supabase.channel(`layout-jobs-count-${Math.random().toString(36).slice(2)}`);
    channel
      .on("postgres_changes", { event: "*", schema: "public", table: "jobs" }, () => load())
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="flex h-full flex-col">
      <div className={cn("h-16 flex items-center border-b border-sidebar-border shrink-0", collapsed ? "px-3 justify-center" : "px-5")}>
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-slate-900 flex items-center justify-center text-white shrink-0 text-[11px] font-bold tracking-tight">
            IQ
          </div>
          {!collapsed && <div className="text-base font-bold tracking-tight text-sidebar-foreground">PMM Career Agent</div>}
        </div>
      </div>

      {!collapsed && (
        <div className="px-5 pt-5 pb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
          Navigation
        </div>
      )}

      <nav className={cn("space-y-1 shrink-0", collapsed ? "px-2 pt-3" : "px-3")}>
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-lg text-sm transition-colors relative",
                collapsed ? "px-2.5 py-2.5 justify-center" : "px-3 py-2.5",
                isActive
                  ? "bg-primary-soft text-primary font-semibold"
                  : "text-sidebar-foreground hover:bg-sidebar-accent/60"
              )
            }
            title={collapsed ? item.label : undefined}
          >
            <item.icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="flex-1">{item.label}</span>}
            {item.to === "/" && newCount > 0 && (
              <span
                className={cn(
                  "rounded-full bg-primary text-primary-foreground text-[10px] font-semibold flex items-center justify-center",
                  collapsed ? "absolute top-1 right-1 h-4 min-w-4 px-1" : "h-5 min-w-5 px-1.5"
                )}
              >
                {newCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="flex-1" />

      <div className={cn("border-t border-sidebar-border shrink-0", collapsed ? "p-2" : "p-3")}>
        <div className={cn("flex items-center gap-3 rounded-lg p-2", collapsed && "justify-center")}>
          <div className="h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-semibold shrink-0">
            SM
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-sidebar-foreground truncate">Srividya Mahadevan</div>
              <div className="text-[11px] text-muted-foreground truncate">Single-user mode</div>
            </div>
          )}
        </div>
        <div className={cn("flex items-center mt-2", collapsed ? "flex-col gap-2" : "justify-between")}>
          <button
            type="button"
            onClick={lockApp}
            className="h-8 w-8 rounded-full border border-sidebar-border bg-background flex items-center justify-center text-muted-foreground hover:text-foreground"
            aria-label="Lock app"
            title="Lock app"
          >
            <Lock className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(COLLAPSE_KEY) === "1";
  });

  const toggle = () => {
    setCollapsed((c) => {
      const next = !c;
      try { window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0"); } catch { /* ignore */ }
      return next;
    });
  };

  return (
    <div className="min-h-screen flex w-full bg-background">
      <aside
        className={cn(
          "hidden md:flex flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200",
          collapsed ? "w-16" : "w-64"
        )}
      >
        <SidebarContents collapsed={collapsed} onToggle={toggle} />
      </aside>

      <main className="flex-1 min-w-0 flex flex-col">
        <div className="md:hidden flex items-center h-14 px-3 border-b border-border">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-64 bg-sidebar flex flex-col">
              <SidebarContents collapsed={false} onToggle={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>
          <div className="ml-2 flex items-center gap-2">
            <div className="h-7 w-7 rounded-md bg-slate-900 flex items-center justify-center text-white text-[10px] font-bold">
              IQ
            </div>
            <div className="text-sm font-bold">PMM Career Agent</div>
          </div>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
