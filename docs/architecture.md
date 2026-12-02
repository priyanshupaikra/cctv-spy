# System Architecture

## Overview

`ClassView` is a low-cost, privacy-first live classroom viewing system:

1. **Ingest (Teacher Phone -> VPS):**
   - Today: Teacher runs **Larix Broadcaster** on an Android/iOS phone and pushes 480p (~500 kbps) RTMP or SRT video to `MediaMTX` on a single cheap VPS ($4–$6/month).
   - Future: An on-premise school gateway (e.g. Raspberry Pi / mini-PC) can pull local CCTV RTSP streams and push them outbound to MediaMTX using the same per-class `stream_path`, **without opening any inbound firewall ports or port-forwarding at the school**.

2. **Media Server (`server/`):**
   - `bluenviron/mediamtx:1.21.4` receives RTMP (TCP 1935) / SRT (UDP 8890) and packages live HLS (`.m3u8` + `.ts` segments).
   - `stream-auth` (Node 22) handles MediaMTX `authMethod: http`:
     - `publish`: verifies per-class `publish_username` and `publish_password` against Supabase `classes`.
     - `read`: verifies a 5-minute HS256 JWT signed with `STREAM_JWT_SECRET` and scoped to `mediamtx_permissions: [{ action: "read", path: "<stream_path>" }]`.
     - `GET /live-paths`: returns currently active `stream_path` names from MediaMTX's internal Control API (`:9997`).
   - `caddy:2.9-alpine` terminates HTTPS (ports 80/443) with automatic Let's Encrypt certificates and proxies HLS + `/live-paths`.

3. **Backend & Auth (`supabase/`):**
   - PostgreSQL with Row Level Security (RLS) on every table (`schools`, `profiles`, `classes`, `students`, `parents`, `parent_students`, `consents`, `view_logs`, `app_settings`).
   - Edge Function `get-stream-token`: verifies parent identity, child enrollment in the requested class, accepted consent (`v1.0`), and school viewing hours, then returns a 5-minute JWT + HLS URL and writes a `view_logs` row.

4. **Clients:**
   - `admin-web/` (Next.js + Tailwind, hosted free on Vercel): School admin manages classes, students, parents, CSV imports, consent status, view logs, and Test Mode.
   - `parent-app/` (Flutter Android APK): Parents sign in, accept one-time consent per child, see Live/Offline badges, and watch streams with `FLAG_SECURE` (screenshot/recording blocked) and automatic 4m15s token refresh.
