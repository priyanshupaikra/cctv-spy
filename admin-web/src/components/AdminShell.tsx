"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Video,
  GraduationCap,
  Users,
  FileCheck,
  History,
  Settings,
  LogOut,
  Menu,
  X,
  AlertTriangle,
} from "lucide-react";
import { getAdminContext, supabase } from "@/lib/supabase";

const navItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/classes", label: "Classes", icon: Video },
  { href: "/students", label: "Students", icon: GraduationCap },
  { href: "/parents", label: "Parents", icon: Users },
  { href: "/consents", label: "Consents", icon: FileCheck },
  { href: "/logs", label: "View Logs", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function AdminShell({
  children,
}: {
  children: (ctx: { schoolId: string; fullName: string }) => React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [ctx, setCtx] = useState<{ schoolId: string; fullName: string } | null>(null);
  const [testMode, setTestMode] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const admin = await getAdminContext();
      if (!admin) {
        router.replace("/login");
        return;
      }
      const { data: setting } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "test_mode")
        .maybeSingle();

      if (mounted) {
        setCtx({ schoolId: admin.profile.school_id, fullName: admin.profile.full_name || "Admin" });
        setTestMode(Boolean(setting?.value?.enabled));
        setChecking(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [router]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (checking || !ctx) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Checking admin session...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Mobile Header */}
      <header className="md:hidden flex items-center justify-between bg-slate-900 text-white px-4 py-3">
        <span className="font-bold tracking-tight">ClassView Admin</span>
        <button onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle Menu">
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          menuOpen ? "block" : "hidden"
        } md:block w-full md:w-60 bg-slate-900 text-slate-100 flex-shrink-0`}
      >
        <div className="hidden md:flex items-center gap-2 px-5 py-5 border-b border-slate-800">
          <Video className="text-blue-400" size={22} />
          <span className="font-bold text-lg tracking-tight">ClassView Admin</span>
        </div>

        <nav className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon size={18} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 mt-4 border-t border-slate-800">
          <div className="px-3 py-1 text-xs text-slate-400 truncate">{ctx.fullName}</div>
          <button
            onClick={handleLogout}
            className="mt-1 w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        {testMode && (
          <div className="bg-amber-100 border-b border-amber-300 text-amber-900 px-4 py-2.5 text-sm flex items-center gap-2">
            <AlertTriangle size={16} className="flex-shrink-0" />
            <span>
              <strong>Test Mode is ON:</strong> All logged-in parents can view every camera without consent or time limits.{" "}
              <Link href="/settings" className="underline font-semibold">
                Turn off in Settings
              </Link>{" "}
              before real use.
            </span>
          </div>
        )}
        <div className="p-4 md:p-8 max-w-6xl mx-auto">{children(ctx)}</div>
      </main>
    </div>
  );
}
