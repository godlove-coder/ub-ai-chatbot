import { NextResponse } from "next/server";
import { supabaseAdmin, currentUser } from "@/lib/supabase-server";
import { embedQuery, toVector } from "@/lib/embeddings";
import { answer, NOT_AVAILABLE, type Turn } from "@/lib/claude";
import { allow } from "@/lib/rate-limit";

export const maxDuration = 60;

type Body = {
  message: string;
  conversationId?: string | null;
  history?: Turn[];
  mode?: "general" | "equipment";
  equipment?: string | null;
};

type Passage = { id: string; title: string; content: string; similarity: number };

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Body;
  const question = (typeof body.message === "string" ? body.message : "").trim().slice(0, 2000);
  if (!question) return NextResponse.json({ error: "Empty message" }, { status: 400 });

  const user = await currentUser(); // null for visitors
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!allow(user?.id ?? ip)) return NextResponse.json({ error: "Too many questions. Please wait a minute." }, { status: 429 });

  try {
    const sb = supabaseAdmin();
    const equipment = body.mode === "equipment" ? body.equipment?.trim().slice(0, 100) || null : null;
    const searchText = equipment ? `${equipment}: ${question}` : question;

    const qv = toVector(await embedQuery(searchText));
    const search = async (category: string | null) => {
      const { data, error } = await sb.rpc("match_chunks", {
        query_embedding: qv, match_count: 5, min_similarity: 0.3, filter_category: category,
      });
      if (error) throw new Error(error.message);
      return (data ?? []) as Passage[];
    };
    // Equipment questions look in the manuals (category "Equipment") first, then in everything.
    let passages = equipment ? await search("Equipment") : [];
    if (!passages.length) passages = await search(null);

    const history = (Array.isArray(body.history) ? body.history : [])
      .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string")
      .map((t) => ({ role: t.role, content: t.content.slice(0, 1500) }));

    const text = passages.length ? await answer({ question, passages, history, equipment }) : NOT_AVAILABLE;

    // Save the conversation (visitors get user_id = null).
    let conversationId = body.conversationId ?? null;
    if (conversationId && user) {
      const { data: own } = await sb.from("conversations").select("id").eq("id", conversationId).eq("user_id", user.id).maybeSingle();
      if (!own) conversationId = null;
    } else if (conversationId && !user) {
      const { data: own } = await sb.from("conversations").select("id").eq("id", conversationId).is("user_id", null).maybeSingle();
      if (!own) conversationId = null;
    }
    if (!conversationId) {
      const { data: conv } = await sb.from("conversations")
        .insert({ user_id: user?.id ?? null, title: question.slice(0, 80) }).select("id").single();
      conversationId = conv?.id ?? null;
    }
    if (conversationId) {
      await sb.from("messages").insert({ conversation_id: conversationId, sender: "user", content: question });
      const { data: reply } = await sb.from("messages")
        .insert({ conversation_id: conversationId, sender: "assistant", content: text }).select("id").single();
      if (reply && passages.length) {
        await sb.from("message_sources").insert(
          passages.map((p) => ({ message_id: reply.id, chunk_id: p.id, similarity_score: p.similarity }))
        );
      }
    }

    const sources = [...new Map(passages.map((p) => [p.title, { title: p.title, similarity: p.similarity }])).values()];
    return NextResponse.json({ answer: text, sources, conversationId });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: `The assistant could not answer: ${msg}` }, { status: 500 });
  }
}
