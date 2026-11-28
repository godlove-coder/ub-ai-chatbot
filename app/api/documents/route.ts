import { NextResponse } from "next/server";
import { requireAdmin, supabaseAdmin } from "@/lib/supabase-server";
import { extractText } from "@/lib/extract";
import { chunkText } from "@/lib/chunk";
import { embedDocuments, toVector } from "@/lib/embeddings";

export const maxDuration = 120;

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { data } = await supabaseAdmin().from("documents")
    .select("id,title,category,status,error,created_at").order("created_at", { ascending: false });
  return NextResponse.json({ documents: data ?? [] });
}

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file" }, { status: 400 });
  if (file.size > 15 * 1024 * 1024) return NextResponse.json({ error: "File is larger than 15 MB" }, { status: 400 });
  const title = String(form.get("title") || file.name).slice(0, 200);
  const category = String(form.get("category") || "General");

  const sb = supabaseAdmin();
  const { data: doc, error } = await sb.from("documents")
    .insert({ title, category, uploaded_by: admin.id, status: "processing" }).select("id").single();
  if (error || !doc) return NextResponse.json({ error: error?.message ?? "Could not save" }, { status: 500 });

  try {
    const path = `${doc.id}/${file.name.replace(/[^\w.\-]+/g, "_")}`;
    const up = await sb.storage.from("documents").upload(path, file, { contentType: file.type || undefined });
    if (up.error) throw new Error(up.error.message);

    const chunks = chunkText(await extractText(file));
    if (!chunks.length) throw new Error("No readable text found (scanned PDFs need OCR first).");
    const vectors = await embedDocuments(chunks);
    const rows = chunks.map((content, i) => ({
      document_id: doc.id, chunk_index: i, content, embedding: toVector(vectors[i]),
    }));
    for (let i = 0; i < rows.length; i += 100) {
      const { error: e } = await sb.from("document_chunks").insert(rows.slice(i, i + 100));
      if (e) throw new Error(e.message);
    }
    await sb.from("documents").update({ status: "ready", file_path: path, error: null }).eq("id", doc.id);
    return NextResponse.json({ id: doc.id, chunks: chunks.length });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Processing failed";
    await sb.from("documents").update({ status: "failed", error: message }).eq("id", doc.id);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  const sb = supabaseAdmin();
  const { data: doc } = await sb.from("documents").select("file_path").eq("id", id).single();
  if (doc?.file_path) await sb.storage.from("documents").remove([doc.file_path]);
  await sb.from("documents").delete().eq("id", id); // chunks are removed by cascade
  return NextResponse.json({ ok: true });
}
