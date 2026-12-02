// ==============================================================================
// Supabase Edge Function: get-stream-token
// ==============================================================================
// Input:  POST { "class_id": "<uuid>" }
// Auth:   Supabase user JWT in Authorization: Bearer <token>
// Output: { token, hlsUrl, logId, expiresIn, streamPath, testMode }
//
// Checks (when app_settings.test_mode = false):
//   1. User is logged in and has a parent record.
//   2. Parent has at least one child enrolled in `class_id`.
//   3. Parent has accepted consent (v1.0) for at least one child in `class_id`.
//   4. Current time in the school's timezone is within [view_start, view_end].
//
// TEST MODE (when app_settings.test_mode = true):
//   Skips checks 2, 3, and 4 and allows any logged-in parent to view ALL classes.
//   >>> TURN OFF TEST MODE BEFORE REAL USE! <<<
// ==============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const CONSENT_VERSION = "v1.0";
const TOKEN_TTL_SECONDS = 300; // 5 minutes

function base64UrlEncode(data: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < data.length; i++) {
    binary += String.fromCharCode(data[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlEncodeJson(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return base64UrlEncode(bytes);
}

/**
 * Sign an HS256 JWT using Web Crypto (zero external dependencies).
 */
async function signStreamJwt(
  secret: string,
  userId: string,
  streamPath: string
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    sub: userId,
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
    mediamtx_permissions: [
      {
        action: "read",
        path: streamPath,
      },
    ],
  };

  const signingInput = `${base64UrlEncodeJson(header)}.${base64UrlEncodeJson(payload)}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

/**
 * Return current HH:MM:SS in the school's IANA timezone (e.g. "Asia/Kolkata").
 */
function currentTimeInTimezone(tz: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz || "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("hour")}:${get("minute")}:${get("second")}`;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const streamJwtSecret = Deno.env.get("STREAM_JWT_SECRET") ?? "";
    const streamDomain = Deno.env.get("STREAM_DOMAIN") ?? "";

    if (!supabaseUrl || !serviceRoleKey || !streamJwtSecret || !streamDomain) {
      return jsonResponse(
        { error: "Server misconfigured: missing STREAM_JWT_SECRET or STREAM_DOMAIN" },
        500
      );
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return jsonResponse({ error: "Missing Authorization header" }, 401);
    }
    const userJwt = authHeader.replace("Bearer ", "");

    // Admin client (bypasses RLS for server-side verification + view_logs insert)
    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: userData, error: userErr } = await admin.auth.getUser(userJwt);
    if (userErr || !userData?.user) {
      return jsonResponse({ error: "Invalid or expired login session" }, 401);
    }
    const user = userData.user;

    const { class_id } = await req.json().catch(() => ({}));
    if (!class_id || typeof class_id !== "string") {
      return jsonResponse({ error: "class_id is required" }, 400);
    }

    // Check test_mode setting
    const { data: settingRow } = await admin
      .from("app_settings")
      .select("value")
      .eq("key", "test_mode")
      .maybeSingle();
    const testMode = Boolean(settingRow?.value?.enabled);

    // Fetch class + school timezone
    const { data: cls, error: clsErr } = await admin
      .from("classes")
      .select("id, school_id, name, stream_path, view_start, view_end, is_active, schools(timezone)")
      .eq("id", class_id)
      .maybeSingle();

    if (clsErr || !cls) {
      return jsonResponse({ error: "Class not found" }, 404);
    }
    if (!cls.is_active) {
      return jsonResponse({ error: "Class stream is currently disabled" }, 403);
    }

    // Check if caller is an admin of this school
    const { data: callerProfile } = await admin
      .from("profiles")
      .select("role, school_id")
      .eq("id", user.id)
      .maybeSingle();
    const isSchoolAdmin =
      callerProfile?.role === "admin" && callerProfile?.school_id === cls.school_id;

    // Find parent record (if any)
    const { data: parent } = await admin
      .from("parents")
      .select("id, school_id")
      .eq("user_id", user.id)
      .maybeSingle();

    // =========================================================================
    // PRODUCTION ACCESS CHECKS (skipped for school admins or when test_mode = true)
    // =========================================================================
    if (!testMode && !isSchoolAdmin) {
      if (!parent) {
        return jsonResponse({ error: "No parent profile linked to this account" }, 403);
      }

      // 1. Verify parent has a child in this class
      const { data: links } = await admin
        .from("parent_students")
        .select("student_id, students!inner(id, class_id)")
        .eq("parent_id", parent.id)
        .eq("students.class_id", cls.id);

      const studentIds = (links ?? []).map((l: { student_id: string }) => l.student_id);
      if (studentIds.length === 0) {
        return jsonResponse(
          { error: "Access denied: you do not have a child in this class" },
          403
        );
      }

      // 2. Verify consent exists for at least one child in this class
      const { data: consentRows } = await admin
        .from("consents")
        .select("id")
        .eq("parent_id", parent.id)
        .eq("consent_version", CONSENT_VERSION)
        .in("student_id", studentIds)
        .limit(1);

      if (!consentRows || consentRows.length === 0) {
        return jsonResponse(
          { error: "Consent required before viewing this class" },
          403
        );
      }

      // 3. Verify viewing hours in school's timezone
      const tz = (cls.schools as { timezone?: string } | null)?.timezone ?? "Asia/Kolkata";
      const nowTime = currentTimeInTimezone(tz);
      if (nowTime < cls.view_start || nowTime > cls.view_end) {
        return jsonResponse(
          {
            error: `Viewing is only allowed between ${cls.view_start.slice(0, 5)} and ${cls.view_end.slice(0, 5)} (${tz})`,
          },
          403
        );
      }
    }

    // Mint 5-minute JWT scoped strictly to this class's stream_path
    const token = await signStreamJwt(streamJwtSecret, user.id, cls.stream_path);
    const cleanDomain = streamDomain.replace(/^https?:\/\//, "").replace(/\/$/, "");
    const isLocalHost = cleanDomain === "localhost" || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(cleanDomain);
    const scheme = streamDomain.startsWith("http://") || isLocalHost ? "http" : "https";
    const hlsUrl = `${scheme}://${cleanDomain}/${cls.stream_path}/index.m3u8?jwt=${token}`;

    // Write audit log (if user has a parent record)
    let logId: string | null = null;
    if (parent) {
      const { data: logRow } = await admin
        .from("view_logs")
        .insert({
          school_id: cls.school_id,
          parent_id: parent.id,
          class_id: cls.id,
        })
        .select("id")
        .single();
      logId = logRow?.id ?? null;
    }

    return jsonResponse({
      token,
      hlsUrl,
      logId,
      expiresIn: TOKEN_TTL_SECONDS,
      streamPath: cls.stream_path,
      testMode,
    });
  } catch (err) {
    console.error("[get-stream-token] Error:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
