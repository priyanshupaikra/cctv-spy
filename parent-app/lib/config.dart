// ==============================================================================
// ClassView App Configuration
// ==============================================================================
// Paste your real Supabase & Stream Server values here before building the APK.
// For a beginner:
//   1. Supabase URL & Anon Key -> Supabase Dashboard -> Project Settings -> API
//   2. Stream Domain           -> Same domain you put in server/.env (no https://)
// ==============================================================================

class AppConfig {
  // Paste your Supabase Project URL here:
  static const String supabaseUrl = 'https://bysflsztunmwjlrtewvf.supabase.co';

  // Paste your Supabase anon/public key here (safe to ship in mobile apps):
  static const String supabaseAnonKey = 'sb_publishable_nEDVrNKy4mHxVChZjHS1Eg_X1IRY8VY';

  // Paste your media server domain (NO https://, NO trailing slash):
  static const String streamDomain = 'cam.example.com';

  // Set to true in production once you configure an SMS provider (e.g. Twilio/MSG91)
  // in Supabase Auth. Keep false while testing with email + password seed accounts.
  static const bool usePhoneOtp = false;

  // Must match CONSENT_VERSION in supabase/functions/get-stream-token/index.ts
  static const String consentVersion = 'v1.0';
}
