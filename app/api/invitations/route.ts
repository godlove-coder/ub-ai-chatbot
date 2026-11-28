import { NextResponse } from "next/server";
import { requireAdmin, supabaseAdmin } from "@/lib/supabase-server";

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { data } = await supabaseAdmin().from("admin_invitations")
    .select("id,email,status,expires_at,created_at").order("created_at", { ascending: false });
  return NextResponse.json({ invitations: data ?? [] });
}

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { email } = (await req.json().catch(() => ({}))) as { email?: string };
  const clean = (email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) return NextResponse.json({ error: "Enter a valid e-mail address" }, { status: 400 });
  const sb = supabaseAdmin();

  // If the person already has an account, promote them directly.
  // (eq on the lower-cased address: ilike would treat "_" and "%" in an e-mail as wildcards.)
  const { data: existing } = await sb.from("profiles").select("id,role").eq("email", clean).maybeSingle();
  if (existing) {
    if (existing.role === "admin") return NextResponse.json({ error: "This person is already an administrator" }, { status: 409 });
    await sb.from("profiles").update({ role: "admin" }).eq("id", existing.id);
    return NextResponse.json({ ok: true, promoted: true });
  }

  // Do not stack duplicate pending invitations for the same address.
  const { data: pending } = await sb.from("admin_invitations").select("id")
    .eq("email", clean).eq("status", "pending").gt("expires_at", new Date().toISOString()).limit(1);
  if (pending?.length) return NextResponse.json({ error: "A pending invitation already exists for this e-mail" }, { status: 409 });
  const { error } = await sb.from("admin_invitations").insert({ email: clean, invited_by: admin.id });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, promoted: false });
}

export async function DELETE(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await supabaseAdmin().from("admin_invitations").update({ status: "revoked" }).eq("id", id);
  return NextResponse.json({ ok: true });
}
