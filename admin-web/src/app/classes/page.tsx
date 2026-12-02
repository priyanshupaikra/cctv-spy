"use client";

import { useEffect, useState } from "react";
import AdminShell from "@/components/AdminShell";
import { STREAM_DOMAIN, supabase } from "@/lib/supabase";
import { Copy, Check, Plus, Pencil } from "lucide-react";

type ClassRow = {
  id: string;
  name: string;
  stream_path: string;
  publish_username: string;
  publish_password: string;
  view_start: string;
  view_end: string;
  is_active: boolean;
};

function ClassesContent({ schoolId }: { schoolId: string }) {
  const [rows, setRows] = useState<ClassRow[]>([]);
  const [editing, setEditing] = useState<Partial<ClassRow> | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data } = await supabase.from("classes").select("*").order("name");
    setRows((data || []) as ClassRow[]);
  }

  useEffect(() => {
    load();
  }, []);

  function openNew() {
    const rand = Math.random().toString(36).slice(2, 10);
    setEditing({
      name: "",
      stream_path: "",
      publish_username: `teacher_${rand.slice(0, 4)}`,
      publish_password: `cam_${rand}`,
      view_start: "08:30:00",
      view_end: "15:30:00",
      is_active: true,
    });
    setError(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setError(null);

    const payload = {
      school_id: schoolId,
      name: editing.name?.trim(),
      stream_path: editing.stream_path?.trim().toLowerCase().replace(/\s+/g, "-"),
      publish_username: editing.publish_username?.trim(),
      publish_password: editing.publish_password?.trim(),
      view_start: editing.view_start,
      view_end: editing.view_end,
      is_active: editing.is_active ?? true,
    };

    const res = editing.id
      ? await supabase.from("classes").update(payload).eq("id", editing.id)
      : await supabase.from("classes").insert(payload);

    if (res.error) {
      setError(res.error.message);
      return;
    }
    setEditing(null);
    load();
  }

  function copyText(key: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Classes & Cameras</h1>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
        >
          <Plus size={16} /> Add Class
        </button>
      </div>

      {editing && (
        <form onSubmit={save} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h2 className="font-semibold text-lg">{editing.id ? "Edit Class" : "New Class"}</h2>
          {error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{error}</div>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Class Name</label>
              <input
                required
                value={editing.name || ""}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g. Class 1A"
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Stream Path (URL slug)</label>
              <input
                required
                value={editing.stream_path || ""}
                onChange={(e) => setEditing({ ...editing, stream_path: e.target.value })}
                placeholder="e.g. class-1a"
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Larix Publish Username</label>
              <input
                required
                value={editing.publish_username || ""}
                onChange={(e) => setEditing({ ...editing, publish_username: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Larix Publish Password</label>
              <input
                required
                value={editing.publish_password || ""}
                onChange={(e) => setEditing({ ...editing, publish_password: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Viewing Start</label>
              <input
                type="time"
                step="1"
                required
                value={editing.view_start || "08:30:00"}
                onChange={(e) => setEditing({ ...editing, view_start: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Viewing End</label>
              <input
                type="time"
                step="1"
                required
                value={editing.view_end || "15:30:00"}
                onChange={(e) => setEditing({ ...editing, view_end: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={editing.is_active ?? true}
              onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
            />
            Class stream active
          </label>
          <div className="flex gap-2">
            <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium">
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 bg-slate-100 rounded-lg text-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {rows.map((c) => {
          const rtmpUrl = `rtmp://${STREAM_DOMAIN}:1935/${c.stream_path}`;
          return (
            <div key={c.id} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-lg">{c.name}</h3>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        c.is_active ? "bg-green-100 text-green-800" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {c.is_active ? "Active" : "Disabled"}
                    </span>
                  </div>
                  <p className="text-sm text-slate-500">
                    Path: <code>{c.stream_path}</code> • Hours: {c.view_start.slice(0, 5)} – {c.view_end.slice(0, 5)}
                  </p>
                </div>
                <button
                  onClick={() => setEditing(c)}
                  className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"
                >
                  <Pencil size={14} /> Edit
                </button>
              </div>

              <div className="bg-slate-50 rounded-lg p-3 text-sm space-y-1.5 border border-slate-200">
                <div className="font-medium text-slate-700">Larix Broadcaster Publish Details</div>
                <CopyRow
                  label="RTMP URL"
                  value={rtmpUrl}
                  copied={copiedKey === `${c.id}-url`}
                  onCopy={() => copyText(`${c.id}-url`, rtmpUrl)}
                />
                <CopyRow
                  label="Username"
                  value={c.publish_username}
                  copied={copiedKey === `${c.id}-user`}
                  onCopy={() => copyText(`${c.id}-user`, c.publish_username)}
                />
                <CopyRow
                  label="Password"
                  value={c.publish_password}
                  copied={copiedKey === `${c.id}-pass`}
                  onCopy={() => copyText(`${c.id}-pass`, c.publish_password)}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CopyRow({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="truncate">
        <span className="text-slate-500 mr-2">{label}:</span>
        <code className="text-slate-900">{value}</code>
      </div>
      <button
        type="button"
        onClick={onCopy}
        className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-white border rounded hover:bg-slate-100 flex-shrink-0"
      >
        {copied ? <Check size={13} className="text-green-600" /> : <Copy size={13} />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export default function ClassesPage() {
  return <AdminShell>{({ schoolId }) => <ClassesContent schoolId={schoolId} />}</AdminShell>;
}
