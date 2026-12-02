import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const STREAM_DOMAIN = (process.env.NEXT_PUBLIC_STREAM_DOMAIN || "cam.example.com")
  .replace(/^https?:\/\//, "")
  .replace(/\/$/, "");

export async function fetchLivePaths(): Promise<Set<string>> {
  try {
    const res = await fetch(`https://${STREAM_DOMAIN}/live-paths`, { cache: "no-store" });
    if (!res.ok) return new Set();
    const data = (await res.json()) as { livePaths?: string[] };
    return new Set(data.livePaths || []);
  } catch {
    return new Set();
  }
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
