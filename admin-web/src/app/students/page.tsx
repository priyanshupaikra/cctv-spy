"use client";

import { useEffect, useState } from "react";
import AdminShell from "@/components/AdminShell";
import { supabase } from "@/lib/supabase";
import { Plus, Upload, Pencil } from "lucide-react";

type ClassOption = { id: string; name: string };
type StudentRow = {
  id: string;
  name: string;
  roll_number: string | null;
  class_id: string;
  classes?: { name: string } | null;
};

function StudentsContent({ schoolId }: { schoolId: string }) {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [editing, setEditing] = useState<Partial<StudentRow> | null>(null);
  const [csvStatus, setCsvStatus] = useState<string | null>(null);

  async function load() {
    const [stuRes, clsRes] = await Promise.all([
      supabase.from("students").select("id, name, roll_number, class_id, classes(name)").order("name"),
      supabase.from("classes").select("id, name").order("name"),
    ]);
    setStudents((stuRes.data || []) as unknown as StudentRow[]);
    setClasses((clsRes.data || []) as ClassOption[]);
  }

  useEffect(() => {
    load();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const payload = {
      school_id: schoolId,
      name: editing.name?.trim(),
      roll_number: editing.roll_number?.trim() || null,
      class_id: editing.class_id,
    };
    if (editing.id) {
      await supabase.from("students").update(payload).eq("id", editing.id);
    } else {
      await supabase.from("students").insert(payload);
    }
    setEditing(null);
    load();
  }

  // CSV format: name,roll_number,class_name
  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const classByName = new Map(classes.map((c) => [c.name.toLowerCase(), c.id]));

    let inserted = 0;
    let skipped = 0;
    for (let i = 0; i < lines.length; i++) {
      const [name, roll, className] = lines[i].split(",").map((s) => s.trim());
      if (i === 0 && name.toLowerCase() === "name") continue; // skip header
      const classId = classByName.get((className || "").toLowerCase());
      if (!name || !classId) {
        skipped++;
        continue;
      }
      const { error } = await supabase.from("students").insert({
        school_id: schoolId,
        name,
        roll_number: roll || null,
        class_id: classId,
      });
      if (error) skipped++;
      else inserted++;
    }
    setCsvStatus(`CSV imported: ${inserted} added, ${skipped} skipped.`);
    e.target.value = "";
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Students</h1>
        <div className="flex gap-2">
          <label className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-slate-300 text-sm rounded-lg cursor-pointer hover:bg-slate-50">
            <Upload size={16} /> Import CSV
            <input type="file" accept=".csv" className="hidden" onChange={handleCsvUpload} />
          </label>
          <button
            onClick={() => setEditing({ name: "", roll_number: "", class_id: classes[0]?.id || "" })}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
          >
            <Plus size={16} /> Add Student
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        CSV format: <code>name,roll_number,class_name</code> (e.g. <code>Aarav Sharma,LKG-01,LKG</code>)
      </p>

      {csvStatus && <div className="p-3 bg-blue-50 text-blue-800 text-sm rounded-lg">{csvStatus}</div>}

      {editing && (
        <form onSubmit={save} className="bg-white rounded-xl border p-5 space-y-4">
          <h2 className="font-semibold">{editing.id ? "Edit Student" : "Add Student"}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="Student Name"
              value={editing.name || ""}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className="px-3 py-2 border rounded-lg"
            />
            <input
              placeholder="Roll Number"
              value={editing.roll_number || ""}
              onChange={(e) => setEditing({ ...editing, roll_number: e.target.value })}
              className="px-3 py-2 border rounded-lg"
            />
            <select
              required
              value={editing.class_id || ""}
              onChange={(e) => setEditing({ ...editing, class_id: e.target.value })}
              className="px-3 py-2 border rounded-lg"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm">
              Save
            </button>
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 bg-slate-100 rounded-lg text-sm">
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b text-slate-600">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Roll No.</th>
              <th className="px-4 py-3">Class</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {students.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-medium">{s.name}</td>
                <td className="px-4 py-3 text-slate-500">{s.roll_number || "—"}</td>
                <td className="px-4 py-3">{s.classes?.name || "—"}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => setEditing(s)}
                    className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                  >
                    <Pencil size={13} /> Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function StudentsPage() {
  return <AdminShell>{({ schoolId }) => <StudentsContent schoolId={schoolId} />}</AdminShell>;
}
