// ==============================================================================
// Zero-dependency MediaMTX Auth & Live-Status Service (Node.js 22)
// ==============================================================================
// 1. POST /auth       -> Called by MediaMTX (authMethod: http) on publish & read.
//    - action == "publish": checks per-class username & password against Supabase.
//    - action == "read"   : verifies 5-minute HS256 JWT scoped to the stream path.
// 2. GET  /live-paths -> Called by Admin Web & Parent App via Caddy to show
//    "Live" / "Offline" badges without exposing MediaMTX's Control API.
// ==============================================================================

import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 4000);
const STREAM_JWT_SECRET = process.env.STREAM_JWT_SECRET || "";
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const MEDIAMTX_API_URL = (process.env.MEDIAMTX_API_URL || "http://mediamtx:9997").replace(/\/$/, "");

// Optional fallback credentials: "lkg:user:pass,class-2a:user2:pass2"
const FALLBACK_CREDS = new Map();
for (const entry of (process.env.FALLBACK_PUBLISH_CREDENTIALS || "").split(",")) {
  const [path, user, pass] = entry.trim().split(":");
  if (path && user && pass) {
    FALLBACK_CREDS.set(path, { username: user, password: pass });
  }
}

// Short 30-second cache for publish credentials so repeated reconnects don't
// hammer Supabase, while admin password changes still take effect quickly.
const publishCache = new Map(); // path -> { username, password, expiresAt }
const CACHE_TTL_MS = 30_000;

function base64UrlDecode(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  return Buffer.from(padded, "base64");
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verify an HS256 JWT signed with STREAM_JWT_SECRET and check mediamtx_permissions.
 */
function verifyStreamJwt(token, requiredAction, requestedPath) {
  if (!STREAM_JWT_SECRET || !token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;

  const expectedSig = crypto
    .createHmac("sha256", STREAM_JWT_SECRET)
    .update(signingInput)
    .digest("base64url");

  if (!timingSafeEqualStr(sigB64, expectedSig)) return false;

  let header, payload;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString("utf8"));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString("utf8"));
  } catch {
    return false;
  }

  if (header.alg !== "HS256") return false;

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp < nowSec) return false;

  const perms = payload.mediamtx_permissions;
  if (!Array.isArray(perms)) return false;

  return perms.some(
    (p) =>
      p &&
      p.action === requiredAction &&
      (p.path === requestedPath || p.path === "" || p.path === "*")
  );
}

/**
 * Fetch per-class publish username/password from Supabase classes table.
 */
async function getPublishCreds(streamPath) {
  const cached = publishCache.get(streamPath);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const url = `${SUPABASE_URL}/rest/v1/classes?stream_path=eq.${encodeURIComponent(streamPath)}&select=publish_username,publish_password&limit=1`;
      const res = await fetch(url, {
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
      });
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length > 0) {
          const entry = {
            username: rows[0].publish_username,
            password: rows[0].publish_password,
            expiresAt: Date.now() + CACHE_TTL_MS,
          };
          publishCache.set(streamPath, entry);
          return entry;
        }
      }
    } catch (err) {
      console.error("[stream-auth] Supabase lookup error:", err.message);
    }
  }

  return FALLBACK_CREDS.get(streamPath) || null;
}

/**
 * Extract JWT from MediaMTX auth payload (query string ?jwt=..., token, or password).
 */
function extractJwt(body) {
  if (body.token) return body.token;
  if (body.query) {
    const params = new URLSearchParams(body.query);
    const qJwt = params.get("jwt");
    if (qJwt) return qJwt;
  }
  if (body.password && body.password.includes(".")) {
    return body.password;
  }
  return "";
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 64_000) reject(new Error("Body too large"));
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  // 1. MediaMTX HTTP Auth Webhook
  if (req.method === "POST" && req.url === "/auth") {
    try {
      const body = await readJsonBody(req);
      const { action, path, user, password } = body;

      // Teacher publishing via RTMP or SRT
      if (action === "publish") {
        // SRT clients sometimes pass credentials in query (?user=...&pass=...)
        let pubUser = user || "";
        let pubPass = password || "";
        if (!pubUser && body.query) {
          const params = new URLSearchParams(body.query);
          pubUser = params.get("user") || "";
          pubPass = params.get("pass") || params.get("password") || "";
        }

        const creds = await getPublishCreds(path);
        if (
          creds &&
          creds.username &&
          creds.password &&
          timingSafeEqualStr(pubUser, creds.username) &&
          timingSafeEqualStr(pubPass, creds.password)
        ) {
          res.writeHead(200);
          return res.end("OK");
        }
        console.warn(`[stream-auth] Denied publish for path="${path}" user="${pubUser}"`);
        res.writeHead(401);
        return res.end("Unauthorized");
      }

      // Parent viewing via HLS
      if (action === "read") {
        const jwt = extractJwt(body);
        if (verifyStreamJwt(jwt, "read", path)) {
          res.writeHead(200);
          return res.end("OK");
        }
        console.warn(`[stream-auth] Denied read for path="${path}"`);
        res.writeHead(401);
        return res.end("Unauthorized");
      }

      // Deny any other action by default
      res.writeHead(403);
      return res.end("Forbidden");
    } catch (err) {
      console.error("[stream-auth] /auth error:", err.message);
      res.writeHead(400);
      return res.end("Bad Request");
    }
  }

  // 2. Public read-only live stream status (only path names, no secrets)
  if (req.method === "GET" && req.url === "/live-paths") {
    try {
      const mtxRes = await fetch(`${MEDIAMTX_API_URL}/v3/paths/list`);
      if (!mtxRes.ok) {
        res.writeHead(502, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ livePaths: [] }));
      }
      const data = await mtxRes.json();
      const livePaths = (data.items || [])
        .filter((item) => item.ready === true)
        .map((item) => item.name);

      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ livePaths }));
    } catch (err) {
      res.writeHead(502, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ livePaths: [], error: err.message }));
    }
  }

  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true }));
  }

  res.writeHead(404);
  res.end("Not Found");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[stream-auth] Listening on :${PORT}`);
});
