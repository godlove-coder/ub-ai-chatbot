"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import Markdown from "@/components/Markdown";

export default function Equipment() {
  const [items, setItems] = useState<string[]>([]);
  const [equipment, setEquipment] = useState("");
  const [problem, setProblem] = useState("");
  const [answer, setAnswer] = useState<{ text: string; sources: { title: string }[] } | null>(null);
  const [solved, setSolved] = useState<null | boolean>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabaseBrowser().from("equipment").select("name").order("name").then(({ data }) => {
      const names = (data ?? []).map((d) => d.name as string);
      setItems(names); if (names[0]) setEquipment(names[0]);
    });
  }, []);

  const ask = async () => {
    setBusy(true); setErr(""); setSolved(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: problem, mode: "equipment", equipment }),
      });
      const j = await res.json().catch(() => ({ error: `Server error (${res.status})` }));
      if (!res.ok) throw new Error(j.error || "Request failed");
      setAnswer({ text: j.answer, sources: j.sources });
    } catch (e) { setErr(e instanceof Error ? e.message : "Failed"); }
    setBusy(false);
  };

  return (
    <div className="page">
      <div className="card">
        <h1>Equipment help</h1>
        <p className="sub">Choose the equipment, describe the fault and get troubleshooting steps from the DDC manuals.</p>
        <label>Equipment</label>
        <select value={equipment} onChange={(e) => setEquipment(e.target.value)}>
          {items.map((i) => <option key={i}>{i}</option>)}
        </select>
        <label>Describe the fault</label>
        <textarea rows={3} value={problem} onChange={(e) => setProblem(e.target.value)} placeholder="e.g. The projector shows no signal" />
        <button className="btn block" disabled={busy || !problem.trim()} onClick={ask}>{busy ? "Searching manuals…" : "Get troubleshooting steps"}</button>
        {err && <div className="error">{err}</div>}
        {answer && (
          <>
            <div className="steps"><Markdown text={answer.text} /></div>
            {answer.sources.length > 0 && <div className="src">Source: {answer.sources.map((s) => s.title).join(", ")}</div>}
            <div className="actions" style={{ marginTop: 10 }}>
              <strong>Did this solve the problem?</strong>
              <button className="btn ghost" onClick={() => setSolved(true)}>Yes</button>
              <button className="btn ghost" onClick={() => setSolved(false)}>No</button>
            </div>
            {solved === true && <div className="ok">Glad it helped.</div>}
            {solved === false && <div className="error">Please describe the fault in more detail and ask again, or contact a DDC technician.</div>}
          </>
        )}
      </div>
    </div>
  );
}
