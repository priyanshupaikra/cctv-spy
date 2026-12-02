"use client";

import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import AdminShell from "@/components/AdminShell";
import { fetchLivePaths, supabase } from "@/lib/supabase";
import { Play, RefreshCw, X } from "lucide-react";

type ClassRow = { id: string; name: string; stream_path: string; view_start: string; view_end: string };

function normalizeLocalHlsUrl(rawUrl: string): string {
  if (typeof window === "undefined") return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    const isIpOrLocal =
      parsed.hostname === "localhost" || /^\d{1,3}(\.\d{1,3}){3}$/.test(parsed.hostname);
    if (isIpOrLocal) {
      return `/api/hls${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // Keep original URL
  }
  return rawUrl;
}

function LivePlayerModal({ cls, onClose }: { cls: ClassRow; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let hls: Hls | null = null;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    async function startStream(isRefresh = false) {
      if (!isRefresh) {
        setLoading(true);
        setError(null);
      }

      const { data, error: fnErr } = await supabase.functions.invoke("get-stream-token", {
        body: { class_id: cls.id },
      });

      if (cancelled) return;

      if (fnErr || !data?.hlsUrl) {
        setError(data?.error || fnErr?.message || "Failed to load stream");
        setLoading(false);
        return;
      }

      const hlsUrl = normalizeLocalHlsUrl(data.hlsUrl as string);
      const expiresIn = typeof data.expiresIn === "number" ? data.expiresIn : 300;
      const video = videoRef.current;

      if (video) {
        if (hls) {
          hls.destroy();
          hls = null;
        }
        if (Hls.isSupported()) {
          hls = new Hls({ lowLatencyMode: true });
          hls.loadSource(hlsUrl);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            video.play().catch(() => {});
            setLoading(false);
          });
          hls.on(Hls.Events.ERROR, (_evt, errData) => {
            if (errData.fatal) {
              const code = errData.response?.code ? ` (${errData.response.code})` : "";
              const target = hlsUrl.split("?")[0];
              setError(`Stream error: ${errData.details}${code} [${target}]`);
              setLoading(false);
            }
          });
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = hlsUrl;
          video.play().catch(() => {});
          setLoading(false);
        } else {
          setError("HLS playback is not supported in this browser");
          setLoading(false);
        }
      }

      const refreshMs = Math.max((expiresIn - 45) * 1000, 30_000);
      refreshTimer = setTimeout(() => startStream(true), refreshMs);
    }

    startStream();

    return () => {
      cancelled = true;
      if (refreshTimer) clearTimeout(refreshTimer);
      if (hls) hls.destroy();
    };
  }, [cls.id]);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="bg-slate-900 text-white rounded-xl w-full max-w-4xl overflow-hidden shadow-2xl border border-slate-700">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
            <span className="font-semibold">{cls.name}</span>
            <span className="text-xs text-slate-400">/{cls.stream_path}</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close player"
          >
            <X size={18} />
          </button>
        </div>

        <div className="relative bg-black aspect-video flex items-center justify-center">
          <video ref={videoRef} controls muted playsInline className="w-full h-full object-contain" />
          {loading && !error && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-sm text-slate-300">
              Connecting to live stream...
            </div>
          )}
          {error && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/80 text-sm text-red-300 px-6 text-center">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DashboardContent() {
  const [counts, setCounts] = useState({ classes: 0, students: 0, parents: 0 });
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [livePaths, setLivePaths] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [watchingClass, setWatchingClass] = useState<ClassRow | null>(null);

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
                  className="flex items-center justify-between gap-3 p-4 rounded-lg border border-slate-200"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{c.name}</div>
                    <div className="text-xs text-slate-500">
                      /{c.stream_path} • {c.view_start.slice(0, 5)}–{c.view_end.slice(0, 5)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isLive && (
                      <button
                        onClick={() => setWatchingClass(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"
                      >
                        <Play size={12} /> Watch
                      </button>
                    )}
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
                </div>
              );
            })}
          </div>
        )}
      </div>

      {watchingClass && (
        <LivePlayerModal cls={watchingClass} onClose={() => setWatchingClass(null)} />
      )}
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
