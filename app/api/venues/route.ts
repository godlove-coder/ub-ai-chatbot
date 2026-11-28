import { NextResponse } from "next/server";
import { requireAdmin, supabaseAdmin } from "@/lib/supabase-server";

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { name?: string; description?: string; latitude?: unknown; longitude?: unknown };
  // Number("") is 0, so blank fields must be rejected before converting.
  const num = (x: unknown) => (x === null || x === undefined || String(x).trim() === "" ? NaN : Number(String(x).trim()));
  const lat = num(b.latitude), lng = num(b.longitude);
  if (!b.name?.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    return NextResponse.json({ error: "Name, latitude and longitude are required (latitude -90..90, longitude -180..180)" }, { status: 400 });
  const { error } = await supabaseAdmin().from("venues")
    .insert({ name: b.name.trim(), description: b.description?.trim() || null, latitude: lat, longitude: lng, created_by: admin.id });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await supabaseAdmin().from("venues").delete().eq("id", id);
  return NextResponse.json({ ok: true });
}
