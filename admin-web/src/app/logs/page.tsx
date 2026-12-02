"use client";

import { useEffect, useState } from "react";
import AdminShell from "@/components/AdminShell";
import { supabase } from "@/lib/supabase";

type LogRow = {
  id: string;
  started_at: string;
  ended_at: string | null;
  parents?: { name: string } | null;
  classes?: { name: string } | null;
};

function LogsContent() {
  const [logs, setLogs] = useState<LogRow[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("view_logs")
        .select("id, started_at, ended_at, parents(name), classes(name)")
        .order("started_at", { ascending: false })
        .limit(100);
      setLogs((data || []) as unknown as LogRow[]);
    })();
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">View Logs (Latest 100)</h1>
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b text-slate-600">
            <tr>
              <th className="px-4 py-3">Parent</th>
              <th className="px-4 py-3">Class</th>
              <th className="px-4 py-3">Started</th>
              <th className="px-4 py-3">Ended</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3 font-medium">{l.parents?.name || "—"}</td>
                <td className="px-4 py-3">{l.classes?.name || "—"}</td>
                <td className="px-4 py-3 text-slate-600">{new Date(l.started_at).toLocaleString()}</td>
                <td className="px-4 py-3 text-slate-600">
                  {l.ended_at ? new Date(l.ended_at).toLocaleString() : "Active / Not closed"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function LogsPage() {
  return <AdminShell>{() => <LogsContent />}</AdminShell>;
}
