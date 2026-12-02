"use client";

import { useEffect, useState } from "react";
import AdminShell from "@/components/AdminShell";
import { supabase } from "@/lib/supabase";

type PairRow = {
  parentId: string;
  parentName: string;
  studentId: string;
  studentName: string;
  className: string;
  acceptedAt: string | null;
  version: string | null;
};

function ConsentsContent() {
  const [rows, setRows] = useState<PairRow[]>([]);

  useEffect(() => {
    (async () => {
      const [linksRes, consentsRes] = await Promise.all([
        supabase
          .from("parent_students")
          .select("parent_id, student_id, parents(name), students(name, classes(name))"),
        supabase.from("consents").select("parent_id, student_id, accepted_at, consent_version"),
      ]);

      const consentMap = new Map<string, { accepted_at: string; consent_version: string }>();
      for (const c of consentsRes.data || []) {
        consentMap.set(`${c.parent_id}:${c.student_id}`, {
          accepted_at: c.accepted_at,
          consent_version: c.consent_version,
        });
      }

      const list: PairRow[] = (linksRes.data || []).map((l: Record<string, unknown>) => {
        const parent = l.parents as { name?: string } | null;
        const student = l.students as { name?: string; classes?: { name?: string } | null } | null;
        const match = consentMap.get(`${l.parent_id}:${l.student_id}`);
        return {
          parentId: String(l.parent_id),
          parentName: parent?.name || "Unknown",
          studentId: String(l.student_id),
          studentName: student?.name || "Unknown",
          className: student?.classes?.name || "—",
          acceptedAt: match?.accepted_at || null,
          version: match?.consent_version || null,
        };
      });
      setRows(list);
    })();
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Parental Consent Status</h1>
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b text-slate-600">
            <tr>
              <th className="px-4 py-3">Parent</th>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Class</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Accepted At</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={`${r.parentId}-${r.studentId}`}>
                <td className="px-4 py-3 font-medium">{r.parentName}</td>
                <td className="px-4 py-3">{r.studentName}</td>
                <td className="px-4 py-3">{r.className}</td>
                <td className="px-4 py-3">
                  {r.acceptedAt ? (
                    <span className="px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-800 font-medium">
                      Accepted ({r.version})
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-800 font-medium">
                      Pending
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-500">
                  {r.acceptedAt ? new Date(r.acceptedAt).toLocaleString() : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ConsentsPage() {
  return <AdminShell>{() => <ConsentsContent />}</AdminShell>;
}
