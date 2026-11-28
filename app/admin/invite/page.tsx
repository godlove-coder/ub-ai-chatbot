"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

type Inv = { id: string; email: string; status: string };

export default function Invite() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [invs, setInvs] = useState<Inv[]>([]);
  const [busy, setBusy] = useState(false);

  const load = async () => { const r = await fetch("/api/invitations"); if (r.ok) setInvs((await r.json()).invitations); };
  useEffect(() => { load(); }, []);

  const send = async () => {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/invitations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    const j = await r.json();
    if (!r.ok) setMsg({ kind: "error", text: j.error });
    else setMsg({ kind: "ok", text: j.promoted ? "This person already had an account and is now an administrator." : "Invitation saved. Ask them to create an account with this exact e-mail; they will become an administrator automatically." });
    setEmail(""); setBusy(false); load();
  };

  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <Link href="/admin">← Back to dashboard</Link>
      <div className="card" style={{ marginTop: 10 }}>
        <h1>Invite administrator</h1>
        <p className="sub">Administrator accounts are by invitation only.</p>
        <label>Email address</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" />
        <button className="btn block" disabled={busy || !email} onClick={send}>Send invitation</button>
        {msg && <div className={msg.kind}>{msg.text}</div>}
        <h2 style={{ marginTop: 20 }}>Pending invitations</h2>
        <table><tbody>
          {invs.filter((i) => i.status === "pending").map((i) => (
            <tr key={i.id}><td>{i.email}</td><td><span className="badge pending">pending</span></td></tr>
          ))}
        </tbody></table>
      </div>
    </div>
  );
}
