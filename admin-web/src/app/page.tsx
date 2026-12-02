"use client";

import { useEffect, useState } from "react";
import AdminShell from "@/components/AdminShell";
import { fetchLivePaths, supabase } from "@/lib/supabase";
import { RefreshCw } from "lucide-react";

type ClassRow = { id: string; name: string; stream_path: string; view_start: string; view_end: string };

function DashboardContent() {
  const [counts, setCounts] = useState({ classes: 0, students: 0, parents: 0 });
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [livePaths, setLivePaths] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const [clsRes, stuRes, parRes, live] = await Promise.all([
      supabase.from("classes").select("id, name, stream_path, view_start, view_end").order("name"),
      supabase.from("students").select("id", { count: "exact", head: true }),
      supabase.from("parents").select("id", { count: "exact", head: true }),
      fetchLivePaths(),
    ]);

    const clsList = (clsRes.data || []) as ClassRow[];
    setClasses(clsList);
    setCounts({
      classes: clsList.length,
      students: stuRes.count || 0,
      parents: parRes.count || 0,
    });
    setLivePaths(live);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const liveCount = classes.filter((c) => livePaths.has(c.stream_path)).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <button
          onClick={load}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Live Cameras" value={liveCount} highlight />
        <StatCard label="Total Classes" value={counts.classes} />
        <StatCard label="Students" value={counts.students} />
        <StatCard label="Parents" value={counts.parents} />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="font-semibold text-lg mb-4">Camera Status</h2>
        {loading ? (
          <p className="text-slate-500 text-sm">Loading...</p>
        ) : classes.length === 0 ? (
          <p className="text-slate-500 text-sm">No classes configured yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {classes.map((c) => {
              const isLive = livePaths.has(c.stream_path);
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between p-4 rounded-lg border border-slate-200"
                >
                  <div>
                    <div className="font-semibold">{c.name}</div>
                    <div className="text-xs text-slate-500">
                      /{c.stream_path} • {c.view_start.slice(0, 5)}–{c.view_end.slice(0, 5)}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      isLive
                        ? "bg-green-100 text-green-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {isLive ? "LIVE" : "Offline"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <div className="text-xs font-medium text-slate-500 uppercase">{label}</div>
      <div className={`text-3xl font-bold mt-1 ${highlight ? "text-green-600" : "text-slate-900"}`}>
        {value}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return <AdminShell>{() => <DashboardContent />}</AdminShell>;
}
