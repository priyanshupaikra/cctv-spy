import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const STREAM_DOMAIN = (process.env.NEXT_PUBLIC_STREAM_DOMAIN || "cam.example.com")
  .replace(/^https?:\/\//, "")
  .replace(/\/$/, "");

export async function fetchLivePaths(): Promise<Set<string>> {
  const isLocal = STREAM_DOMAIN === "localhost" || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(STREAM_DOMAIN);
  const scheme = isLocal ? "http" : "https";
  const urls = isLocal
    ? [`http://${STREAM_DOMAIN}/live-paths`, "http://localhost/live-paths"]
    : [`${scheme}://${STREAM_DOMAIN}/live-paths`];

  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { livePaths?: string[] };
        return new Set(data.livePaths || []);
      }
    } catch {
      // Try next URL
    }
  }
  return new Set();
}

export async function getAdminContext() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, school_id, role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin") return null;
  return { user, profile };
}
