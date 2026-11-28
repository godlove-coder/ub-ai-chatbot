import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase-server";

// Where the confirmation e-mail link lands. It signs the person in and sends invited
// administrators to the dashboard, everyone else to the chat.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin));

  // Supabase adds ?error=... when the link is expired or was already used.
  if (url.searchParams.get("error")) return to("/?confirm=failed");

  const sb = supabaseServer();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  let error: unknown = null;
  if (code) ({ error } = await sb.auth.exchangeCodeForSession(code));
  else if (tokenHash && type) ({ error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type }));
  else return to("/");

  // The e-mail is already confirmed by the time Supabase redirects here. Signing in only fails when
  // the link is opened in a different browser from the one used to sign up; then they just log in.
  if (error) return to("/?confirm=ok");

  const { data } = await sb.auth.getUser();
  const { data: p } = data.user
    ? await sb.from("profiles").select("role").eq("id", data.user.id).maybeSingle()
    : { data: null };
  return to(p?.role === "admin" ? "/admin" : "/chat");
}
