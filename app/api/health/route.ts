import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Setup check: says which settings this deployment can see (true/false only, never the values).
const NAMES = [
  "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY",
  "ANTHROPIC_API_KEY", "ANTHROPIC_MODEL", "VOYAGE_API_KEY", "VOYAGE_MODEL",
] as const;

export async function GET() {
  const env = Object.fromEntries(NAMES.map((n) => [n, !!process.env[n]?.trim()]));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  return NextResponse.json({
    ok: Object.values(env).every(Boolean),
    env,
    supabaseUrlLooksRight: /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url),
  });
}
