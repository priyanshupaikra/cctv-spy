"use client";

import { useEffect, useState } from "react";
import AdminShell from "@/components/AdminShell";
import { supabase } from "@/lib/supabase";
import { Plus, Upload, Pencil, Link2, Trash2 } from "lucide-react";

type StudentOption = { id: string; name: string; classes?: { name: string } | null };
type ParentRow = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  parent_students?: { id: string; student_id: string; students?: { name: string } | null }[];
};

function ParentsContent({ schoolId }: { schoolId: string }) {
  const [parents, setParents] = useState<ParentRow[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [editing, setEditing] = useState<Partial<ParentRow> | null>(null);
  const [linkingParentId, setLinkingParentId] = useState<string | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [csvStatus, setCsvStatus] = useState<string | null>(null);

  async function load() {
    const [parRes, stuRes] = await Promise.all([
      supabase
        .from("parents")
        .select("id, name, phone, email, parent_students(id, student_id, students(name))")
        .order("name"),
      supabase.from("students").select("id, name, classes(name)").order("name"),
    ]);
    setParents((parRes.data || []) as unknown as ParentRow[]);
    const stuList = (stuRes.data || []) as unknown as StudentOption[];
    setStudents(stuList);
    if (!selectedStudentId && stuList.length > 0) setSelectedStudentId(stuList[0].id);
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
      phone: editing.phone?.trim() || null,
      email: editing.email?.trim() || null,
    };
    if (editing.id) {
      await supabase.from("parents").update(payload).eq("id", editing.id);
    } else {
      await supabase.from("parents").insert(payload);
    }
    setEditing(null);
    load();
  }

  async function addLink(parentId: string) {
    if (!selectedStudentId) return;
    await supabase.from("parent_students").insert({
      parent_id: parentId,
      student_id: selectedStudentId,
    });
    setLinkingParentId(null);
    load();
  }

  async function removeLink(linkId: string) {
    await supabase.from("parent_students").delete().eq("id", linkId);
    load();
  }

  // CSV format: name,phone,email
  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let inserted = 0;
    let skipped = 0;
    for (let i = 0; i < lines.length; i++) {
      const [name, phone, email] = lines[i].split(",").map((s) => s.trim());
      if (i === 0 && name.toLowerCase() === "name") continue;
      if (!name) {
        skipped++;
        continue;
      }
      const { error } = await supabase.from("parents").insert({
        school_id: schoolId,
        name,
        phone: phone || null,
        email: email || null,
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
        <h1 className="text-2xl font-bold">Parents</h1>
        <div className="flex gap-2">
          <label className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-slate-300 text-sm rounded-lg cursor-pointer hover:bg-slate-50">
            <Upload size={16} /> Import CSV
            <input type="file" accept=".csv" className="hidden" onChange={handleCsvUpload} />
          </label>
          <button
            onClick={() => setEditing({ name: "", phone: "", email: "" })}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
          >
            <Plus size={16} /> Add Parent
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        CSV format: <code>name,phone,email</code> (e.g. <code>Priya Sharma,+919800000001,parent1@test.local</code>)
      </p>

      {csvStatus && <div className="p-3 bg-blue-50 text-blue-800 text-sm rounded-lg">{csvStatus}</div>}

      {editing && (
        <form onSubmit={save} className="bg-white rounded-xl border p-5 space-y-4">
          <h2 className="font-semibold">{editing.id ? "Edit Parent" : "Add Parent"}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="Parent Name"
              value={editing.name || ""}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className="px-3 py-2 border rounded-lg"
            />
            <input
              placeholder="Phone (+91...)"
              value={editing.phone || ""}
              onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
              className="px-3 py-2 border rounded-lg"
            />
            <input
              type="email"
              placeholder="Email"
              value={editing.email || ""}
              onChange={(e) => setEditing({ ...editing, email: e.target.value })}
              className="px-3 py-2 border rounded-lg"
            />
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

      <div className="space-y-3">
        {parents.map((p) => (
          <div key={p.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-semibold text-base">{p.name}</div>
                <div className="text-xs text-slate-500">
                  {p.phone || "No phone"} • {p.email || "No email"}
                </div>
              </div>
              <div className="flex gap-3 text-sm">
                <button
                  onClick={() => setLinkingParentId(linkingParentId === p.id ? null : p.id)}
                  className="inline-flex items-center gap-1 text-slate-700 hover:underline"
                >
                  <Link2 size={14} /> Link Student
                </button>
                <button
                  onClick={() => setEditing(p)}
                  className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                >
                  <Pencil size={14} /> Edit
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(p.parent_students || []).map((link) => (
                <span
                  key={link.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 rounded-full text-xs"
                >
                  {link.students?.name || "Student"}
                  <button
                    onClick={() => removeLink(link.id)}
                    className="text-slate-400 hover:text-red-600"
                    title="Unlink"
                  >
                    <Trash2 size={12} />
                  </button>
                </span>
              ))}
              {(!p.parent_students || p.parent_students.length === 0) && (
                <span className="text-xs text-slate-400">No linked students</span>
              )}
            </div>

            {linkingParentId === p.id && (
              <div className="flex flex-wrap gap-2 pt-2 border-t">
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="px-3 py-1.5 border rounded-lg text-sm"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.classes?.name || ""})
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => addLink(p.id)}
                  className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm"
                >
                  Link
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ParentsPage() {
  return <AdminShell>{({ schoolId }) => <ParentsContent schoolId={schoolId} />}</AdminShell>;
}
