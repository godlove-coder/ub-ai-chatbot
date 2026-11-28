import { NextResponse } from "next/server";
import { requireAdmin, supabaseAdmin } from "@/lib/supabase-server";

export async function POST(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { name } = (await req.json().catch(() => ({}))) as { name?: string };
  if (!name?.trim()) return NextResponse.json({ error: "Name required" }, { status: 400 });
  const { error } = await supabaseAdmin().from("equipment").insert({ name: name.trim() });
  if (error?.code === "23505") return NextResponse.json({ error: "That equipment is already in the list" }, { status: 409 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await supabaseAdmin().from("equipment").delete().eq("id", id);
  return NextResponse.json({ ok: true });
}
