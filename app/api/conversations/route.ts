import { NextResponse } from "next/server";
import { currentUser, supabaseAdmin } from "@/lib/supabase-server";

// Chat history for signed-in users. Visitors have no saved history.
// GET            -> list of the user's conversations (newest first)
// GET ?id=...    -> messages of one conversation, with their source documents
// DELETE ?id=... -> delete one conversation
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to see your chat history" }, { status: 401 });
  const sb = supabaseAdmin();
  const id = new URL(req.url).searchParams.get("id");

  if (!id) {
    const { data, error } = await sb.from("conversations")
      .select("id,title,created_at").eq("user_id", user.id)
      .order("created_at", { ascending: false }).limit(50);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ conversations: data ?? [] });
  }

  const { data: conv } = await sb.from("conversations").select("id").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!conv) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });

  const { data: rows, error } = await sb.from("messages")
    .select("id,sender,content,created_at,message_sources(document_chunks(documents(title)))")
    .eq("conversation_id", id).order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  type Row = {
    sender: "user" | "assistant"; content: string;
    message_sources?: { document_chunks?: { documents?: { title?: string } | null } | null }[];
  };
  const messages = ((rows ?? []) as unknown as Row[]).map((m) => {
    const titles = [...new Set((m.message_sources ?? [])
      .map((s) => s.document_chunks?.documents?.title).filter((t): t is string => !!t))];
    return { role: m.sender, content: m.content, sources: titles.map((title) => ({ title })) };
  });
  return NextResponse.json({ messages });
}

export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  const { error } = await supabaseAdmin().from("conversations").delete().eq("id", id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
