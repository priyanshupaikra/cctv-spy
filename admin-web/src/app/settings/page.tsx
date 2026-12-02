"use client";

import { useEffect, useState } from "react";
import AdminShell from "@/components/AdminShell";
import { supabase } from "@/lib/supabase";

function SettingsContent() {
  const [testMode, setTestMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "test_mode")
        .maybeSingle();
      setTestMode(Boolean(data?.value?.enabled));
    })();
  }, []);

  async function toggleTestMode(nextValue: boolean) {
    setSaving(true);
    setMessage(null);
    const { error } = await supabase
      .from("app_settings")
      .upsert({
        key: "test_mode",
        value: { enabled: nextValue },
        updated_at: new Date().toISOString(),
      });

    if (error) {
      setMessage(`Error: ${error.message}`);
    } else {
      setTestMode(nextValue);
      setMessage(
        nextValue
          ? "Test Mode enabled. Remember to turn it OFF before real school use."
          : "Test Mode disabled. Consent, child-class matching, and viewing hours are now enforced."
      );
    }
    setSaving(false);
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-bold">Settings</h1>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold text-lg">Test Mode</h2>
            <p className="text-sm text-slate-600 mt-1">
              When enabled, skips consent and viewing-hours checks and allows every logged-in parent
              to view ALL classrooms. <strong>Turn this OFF before real school use.</strong>
            </p>
          </div>
          <button
            disabled={saving}
            onClick={() => toggleTestMode(!testMode)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold text-white flex-shrink-0 ${
              testMode ? "bg-amber-600 hover:bg-amber-700" : "bg-slate-700 hover:bg-slate-800"
            }`}
          >
            {testMode ? "ON (Click to Turn Off)" : "OFF (Click to Turn On)"}
          </button>
        </div>

        {message && (
          <div className="p-3 rounded-lg bg-slate-100 text-slate-800 text-sm">{message}</div>
        )}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return <AdminShell>{() => <SettingsContent />}</AdminShell>;
}
