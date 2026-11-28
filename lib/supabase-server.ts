import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/** Client acting as the signed-in user (reads the session cookie). */
export function supabaseServer() {
  const store = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            /* called from a server component: middleware refreshes the session */
          }
        },
      },
    }
  );
}

/** Service-role client: bypasses row level security. Server code only, never import in client components. */
export function supabaseAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}

export type Role = "student" | "visitor" | "admin";

/** Returns the signed-in user and role, or null when nobody is signed in. */
export async function currentUser(): Promise<{ id: string; email: string | null; role: Role; fullName: string | null } | null> {
  const sb = supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await sb.from("profiles").select("role, full_name").eq("id", data.user.id).single();
  return {
    id: data.user.id,
    email: data.user.email ?? null,
    role: (profile?.role as Role) ?? "student",
    fullName: profile?.full_name ?? null,
  };
}

export async function requireAdmin() {
  const u = await currentUser();
  return u && u.role === "admin" ? u : null;
}
