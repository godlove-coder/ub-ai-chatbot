import { NextResponse } from "next/server";
import { requireAdmin, supabaseAdmin } from "@/lib/supabase-server";

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { data } = await supabaseAdmin().from("profiles")
    .select("id,full_name,email,role,created_at").order("created_at", { ascending: false });
  return NextResponse.json({ users: data ?? [] });
}

// Change a user's role (student <-> admin).
export async function PATCH(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id, role } = (await req.json().catch(() => ({}))) as { id?: string; role?: string };
  if (!id || (role !== "student" && role !== "admin")) return NextResponse.json({ error: "Give a user id and a role (student or admin)" }, { status: 400 });
  if (id === admin.id && role !== "admin") return NextResponse.json({ error: "You cannot remove your own administrator role" }, { status: 400 });

  const sb = supabaseAdmin();
  if (role !== "admin") {
    const { count } = await sb.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
    if ((count ?? 0) <= 1) return NextResponse.json({ error: "There must be at least one administrator" }, { status: 400 });
  }
  const { error } = await sb.from("profiles").update({ role }).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
