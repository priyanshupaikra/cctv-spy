# ClassView — School Class Live View MVP

A complete, near-zero-cost live classroom viewing system for schools:
- **Media Server (`server/`)**: MediaMTX `v1.21.4` + Caddy HTTPS + lightweight Node auth service on one cheap VPS ($4–$6/month).
- **Backend (`supabase/`)**: Supabase Free Tier (Postgres + RLS + Auth + `get-stream-token` Edge Function).
- **Admin Panel (`admin-web/`)**: Next.js + Tailwind hosted free on Vercel.
- **Parent App (`parent-app/`)**: Flutter Android app (`ClassView`) with `FLAG_SECURE` screenshot blocking and 5-minute auto-refreshing stream tokens.

> **IMPORTANT:** This repository seeds `app_settings.test_mode = true` so you can test all cameras immediately. **Turn Test Mode OFF in Admin Web -> Settings before real school use.**

---

## Step 1: Create the Supabase Project, Run Migrations & Seed, Deploy Edge Function

1. Go to [supabase.com](https://supabase.com), create a free account, and click **New Project**.
2. Save your **Project Reference ID**, **Project URL**, **anon public key**, and **service_role key** (Project Settings -> API).
3. Generate a 64-character random JWT secret on your computer (save it—you will use the exact same secret in Supabase and on your VPS):
   ```bash
   openssl rand -hex 32
   ```
4. Install the Supabase CLI and log in:
   ```bash
   npm install -g supabase
   supabase login
   ```
5. Link this project and push the database migrations:
   ```bash
   cd school-cam
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push
   ```
6. Load the test seed data (1 school, 3 classes, 5 students, 3 test parents, 1 admin):
   - Open **Supabase Dashboard -> SQL Editor -> New query**, paste the contents of `supabase/seed.sql`, and click **Run**.
7. Set the Edge Function secrets and deploy `get-stream-token`:
   ```bash
   supabase secrets set STREAM_JWT_SECRET="PASTE_YOUR_64_CHAR_HEX_SECRET"
   supabase secrets set STREAM_DOMAIN="cam.yourschool.org"
   supabase functions deploy get-stream-token --no-verify-jwt
   ```
   *(Note: `--no-verify-jwt` lets the function's own `admin.auth.getUser(userJwt)` handle user verification cleanly across Supabase gateway versions.)*

---

## Step 2: Rent a VPS, Point the Domain, Run Docker Compose

1. Rent any cheap Ubuntu 24.04 VPS (1 vCPU, 1 GB RAM is plenty, ~$4–$6/month on Hetzner, DigitalOcean, Vultr, or AWS Lightsail).
2. In your domain DNS (e.g. Cloudflare with proxy **OFF / DNS-only**, Namecheap, etc.), create an **A record**:
   - Name: `cam` (for `cam.yourschool.org`)
   - Value: `YOUR_VPS_PUBLIC_IP`
3. Open these firewall ports on your VPS (and cloud security group if applicable):
   ```bash
   sudo ufw allow 22/tcp     # SSH
   sudo ufw allow 80/tcp     # HTTP (Caddy Let's Encrypt)
   sudo ufw allow 443/tcp    # HTTPS (HLS playback + /live-paths)
   sudo ufw allow 443/udp    # HTTP/3
   sudo ufw allow 1935/tcp   # RTMP (Larix Broadcaster)
   sudo ufw allow 8890/udp   # SRT (Larix Broadcaster alternative)
   sudo ufw enable
   ```
4. Install Docker & Docker Compose on the VPS:
   ```bash
   curl -fsSL https://get.docker.com | sh
   ```
5. Copy `school-cam/server/` to the VPS (e.g. via `scp` or `git clone`), create `.env`, and start the stack:
   ```bash
   cd school-cam/server
   cp .env.example .env
   nano .env
   # Fill in STREAM_DOMAIN, STREAM_JWT_SECRET (same as Step 1), SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
   docker compose up -d
   docker compose logs -f
   ```
6. Verify HTTPS & `/live-paths` work:
   ```bash
   curl https://cam.yourschool.org/live-paths
   # Expected: {"livePaths":[]}
   ```

---

## Step 3: Configure Larix Broadcaster on the Teacher Phone

1. Install **Larix Broadcaster** (free on Google Play / App Store) on the teacher's phone.
2. Open Larix -> **Settings (gear icon) -> Connections -> New Connection**:
   - **Name**: `LKG Classroom`
   - **URL**: `rtmp://cam.yourschool.org:1935/lkg` *(copy exact URL from Admin Web -> Classes)*
   - **Mode**: `Audio + Video` (or `Video only` if school policy prefers no audio)
   - **Login (Username)**: `teacher_lkg` *(from Admin Web -> Classes)*
   - **Password**: `lkg_cam_pass_123` *(from Admin Web -> Classes)*
3. Set low-bandwidth defaults (**Settings -> Video**):
   - **Resolution**: `854x480` (480p)
   - **Bitrate**: `500` kbps
   - **FPS**: `24` or `15`
   - **Keyframe interval**: `2` seconds (important for fast HLS startup)
4. Tap the **Record/Stream** button on the main screen. In 2–5 seconds, `curl https://cam.yourschool.org/live-paths` will return `{"livePaths":["lkg"]}`.

---

## Step 4: Run the Admin Web Locally & Deploy Free on Vercel

### Run Locally
```bash
cd school-cam/admin-web
cp .env.example .env.local
# Edit .env.local with your NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_STREAM_DOMAIN
npm install
npm run dev
```
Open `http://localhost:3000` and log in with `admin@test.local` / `AdminPass123!`.

### Deploy Free on Vercel
1. Push `school-cam` to a private GitHub repository.
2. In [vercel.com](https://vercel.com), click **Add New -> Project**, import your repo, and set **Root Directory** to `school-cam/admin-web`.
3. Add Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_STREAM_DOMAIN`
4. Click **Deploy**.

---

## Step 5: Build the Android APK (`ClassView`)

1. Open `school-cam/parent-app/lib/config.dart` and paste your real values:
   - `supabaseUrl`
   - `supabaseAnonKey`
   - `streamDomain` (e.g. `cam.yourschool.org`, no `https://`)
2. Build the release APK:
   ```bash
   cd school-cam/parent-app
   flutter pub get
   flutter build apk --release
   ```
   *(For Play Store / public distribution, copy `android/key.properties.example` to `android/key.properties` and point to your `.jks` keystore first. Without `key.properties`, it falls back to debug signing for easy testing.)*
3. The built APK is at:
   `school-cam/parent-app/build/app/outputs/flutter-apk/app-release.apk`
4. Install it on an Android phone:
   - Via USB (`adb install build/app/outputs/flutter-apk/app-release.apk`), or
   - Send the `.apk` file to the phone and tap it to install ("Install from unknown sources").
5. Log in with a test parent account: `parent1@test.local` / `TestPass123!`.

---

## Step 6: Testing Checklist

See [docs/testing-checklist.md](docs/testing-checklist.md) for the full step-by-step verification list covering:
- Admin & parent login roles
- Live stream playback in Test Mode & `FLAG_SECURE` screenshot blocking
- Turning Test Mode OFF and verifying wrong-parent blocking (`403`)
- 5-minute JWT expiry & automatic refresh
- View logs appearing in Admin Web

---

## Step 7: Before Going Live (Production Checklist)

1. **Turn OFF Test Mode**: Go to **Admin Web -> Settings** and switch **Test Mode** to **OFF**. Verify `app_settings.test_mode` is `{"enabled": false}`.
2. **Written Parental & Teacher Consent**: Collect signed physical or digital consent from parents AND written consent/acknowledgment from classroom teachers/staff before enabling cameras.
3. **DPDP Act (India) Considerations**:
   - Publish a clear privacy notice stating the purpose (child safety), no recording/retention of video, and limited retention of `view_logs` (e.g., auto-delete logs older than 30–90 days).
   - Provide a simple way for parents to withdraw consent and have their account unlinked.
   - Restrict `admin` access strictly to authorized school leadership.
4. **HTTPS Only**: Ensure `admin-web` is served over HTTPS (Vercel does this automatically) and MediaMTX HLS is only accessed via Caddy's HTTPS port `443` (keep port `8888` closed in the firewall).
5. **Rotate Secrets & Change Seed Passwords**:
   - Delete or disable `admin@test.local`, `parent1@test.local`, `parent2@test.local`, `parent3@test.local`.
   - Generate new per-class `publish_password` values in Admin Web -> Classes.
   - Rotate `STREAM_JWT_SECRET` if it was ever shared during testing.
6. **No CCTV Port Forwarding**: When migrating from Larix phone streams to school CCTV/NVR cameras later, use an outbound-only local gateway pushing RTMP/SRT to MediaMTX. **Never** open or port-forward your school router/CCTV ports to the public internet.
