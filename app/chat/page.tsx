"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Markdown from "@/components/Markdown";
import { useSession } from "@/components/useSession";

type Msg = { role: "user" | "assistant"; content: string; sources?: { title: string }[]; error?: boolean };
type Conv = { id: string; title: string | null; created_at: string };

const WELCOME: Msg = { role: "assistant", content: "Hello! Ask me anything about the University of Buea. I answer only from official university documents." };
const SUGGESTIONS = ["What are the admission requirements?", "How do I pay my fees?", "When does the academic year start?", "How do I use the DDC equipment?"];

export default function Chat() {
  const session = useSession();
  const signedIn = !!session.email;
  const [msgs, setMsgs] = useState<Msg[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);
  const [convs, setConvs] = useState<Conv[]>([]);
  const end = useRef<HTMLDivElement>(null);
  // Braces matter: newer Chrome returns a Promise from scrollIntoView, and an effect must
  // return nothing or a cleanup function, otherwise React crashes when the page unmounts.
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);

  const loadConvs = useCallback(async () => {
    if (!signedIn) { setConvs([]); return; }
    const r = await fetch("/api/conversations");
    if (r.ok) setConvs((await r.json()).conversations);
  }, [signedIn]);
  useEffect(() => { loadConvs(); }, [loadConvs]);

  const newChat = () => { if (busy) return; setMsgs([WELCOME]); setConvId(null); setInput(""); };

  const open = async (id: string) => {
    if (busy || id === convId) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/conversations?id=${id}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setMsgs([WELCOME, ...(j.messages as Msg[])]);
      setConvId(id);
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", content: e instanceof Error ? e.message : "Could not open the conversation.", error: true }]);
    }
    setBusy(false);
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this conversation?")) return;
    await fetch(`/api/conversations?id=${id}`, { method: "DELETE" });
    if (id === convId) newChat();
    loadConvs();
  };

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    // Error bubbles are local only; never send them to the model as assistant turns.
    const history = msgs.slice(1).filter((m) => !m.error).map(({ role, content }) => ({ role, content }));
    setMsgs((m) => [...m, { role: "user", content: q }]);
    setInput(""); setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q, conversationId: convId, history }),
      });
      const j = await res.json().catch(() => ({ error: `Server error (${res.status})` }));
      if (!res.ok) throw new Error(j.error || "Request failed");
      const isNew = j.conversationId && j.conversationId !== convId;
      setConvId(j.conversationId);
      setMsgs((m) => [...m, { role: "assistant", content: j.answer, sources: j.sources }]);
      if (isNew) loadConvs();
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", content: e instanceof Error ? e.message : "Something went wrong.", error: true }]);
    }
    setBusy(false);
  };

  return (
    <div className="page">
      <div className={signedIn ? "chat-layout" : ""}>
        {signedIn && (
          <aside className="card history">
            <button className="btn block" style={{ marginTop: 0 }} onClick={newChat} disabled={busy}>+ New chat</button>
            <div className="history-list">
              {convs.map((c) => (
                <div key={c.id} className={`conv ${c.id === convId ? "on" : ""}`}>
                  <button className="conv-title" onClick={() => open(c.id)} title={c.title ?? ""}>
                    {c.title || "Untitled"}
                    <span className="src">{new Date(c.created_at).toLocaleDateString()}</span>
                  </button>
                  <button className="conv-del" aria-label="Delete conversation" onClick={() => remove(c.id)}>×</button>
                </div>
              ))}
              {!convs.length && <div className="sub" style={{ marginTop: 10 }}>Your past chats will appear here.</div>}
            </div>
          </aside>
        )}
        <div className="card chat">
          <div className="chips">
            {SUGGESTIONS.map((s) => <button key={s} className="chip" disabled={busy} onClick={() => send(s)}>{s}</button>)}
            <Link href="/map" className="chip">Find a venue</Link>
          </div>
          <div className="msgs">
            {msgs.map((m, i) => (
              <div key={i} className={`bubble ${m.role === "user" ? "me" : "bot"} ${m.error ? "err" : ""}`}>
                {m.role === "assistant" && !m.error ? <Markdown text={m.content} /> : m.content}
                {m.sources && m.sources.length > 0 && <div className="src">Source: {m.sources.map((s) => s.title).join(", ")}</div>}
              </div>
            ))}
            {busy && <div className="bubble bot typing">Searching the documents…</div>}
            <div ref={end} />
          </div>
          <form className="composer" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type your question…" maxLength={2000} />
            <button className="btn" disabled={busy || !input.trim()}>Send</button>
          </form>
        </div>
      </div>
    </div>
  );
}
