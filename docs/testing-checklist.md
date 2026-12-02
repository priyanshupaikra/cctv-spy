# Testing Checklist

Run through these checks in order before inviting real parents.

## 1. Login & Roles
- [ ] Log into `admin-web` with `admin@test.local` / `AdminPass123!`. Confirm Dashboard loads.
- [ ] Try logging into `admin-web` with `parent1@test.local` / `TestPass123!`. Confirm access is denied.
- [ ] Log into the Android `ClassView` app with `parent1@test.local` / `TestPass123!`. Confirm "My Children" shows Aarav Sharma (LKG) and Diya Sharma (Class 2A).

## 2. Live Stream (Test Mode ON)
- [ ] Start Larix Broadcaster on the teacher phone using LKG's RTMP URL + username + password from `admin-web` -> Classes.
- [ ] In `admin-web` Dashboard, click Refresh and confirm **LKG** shows `LIVE`.
- [ ] In the `ClassView` app, pull to refresh and confirm LKG shows a green `Live` badge.
- [ ] Tap LKG and confirm the live video plays.
- [ ] Confirm the `"Test: all cameras"` tab is visible and can open Class 2A / Class 3B.
- [ ] Attempt to take a screenshot on Android while on the Live View screen. Confirm Android blocks it (`FLAG_SECURE`).

## 3. Production Access Controls (Test Mode OFF)
- [ ] In `admin-web` -> **Settings**, turn **Test Mode OFF**.
- [ ] Restart/refresh `ClassView` as `parent1@test.local`. Confirm `"Test: all cameras"` tab disappears.
- [ ] Tap Aarav Sharma (LKG). Confirm the **Consent** screen appears. Accept consent, then confirm the stream plays (or shows "viewing hours" error if outside `08:30–15:30` IST; temporarily widen `view_start`/`view_end` in Classes if testing at night).
- [ ] Verify **wrong parent is blocked**: call `get-stream-token` as `parent2@test.local` with LKG's `class_id` (parent2 only has a child in Class 2A). Confirm HTTP `403` `"Access denied: you do not have a child in this class"`.

## 4. Token Expiry & Auto-Refresh
- [ ] Leave Live View open for > 5 minutes. Confirm the app silently refreshes the JWT at ~4m15s and playback continues without interruption.
- [ ] Copy an HLS URL with `?jwt=...`, wait 5 minutes, and open it again. Confirm MediaMTX returns `401 Unauthorized`.

## 5. Audit Logs
- [ ] Exit the Live View screen in the app.
- [ ] Open `admin-web` -> **View Logs**. Confirm a row exists for `Priya Sharma` -> `LKG` with both `Started` and `Ended` timestamps.
