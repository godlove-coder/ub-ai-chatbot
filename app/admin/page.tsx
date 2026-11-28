"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-browser";

type Doc = { id: string; title: string; category: string; status: string; error: string | null; created_at: string };
type User = { id: string; full_name: string | null; email: string | null; role: string };
type Inv = { id: string; email: string; status: string; expires_at: string };
type Venue = { id: string; name: string; latitude: number; longitude: number };
type Eq = { id: string; name: string };
const CATEGORIES = ["General", "Fees", "Admissions", "Academic", "Equipment", "Regulations"];

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const j = await res.json().catch(() => ({ error: `Server error (${res.status})` }));
  if (!res.ok) throw new Error(j.error || "Request failed");
  return j as T;
}

export default function Admin() {
  const [tab, setTab] = useState<"documents" | "users" | "invitations" | "venues" | "equipment">("documents");
  const [docs, setDocs] = useState<Doc[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [invs, setInvs] = useState<Inv[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [eq, setEq] = useState<Eq[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("General");
  const [v, setV] = useState({ name: "", description: "", latitude: "", longitude: "" });
  const [eqName, setEqName] = useState("");

  const load = useCallback(async () => {
    const sb = supabaseBrowser();
    try {
      setDocs((await api<{ documents: Doc[] }>("/api/documents")).documents);
      setUsers((await api<{ users: User[] }>("/api/users")).users);
      setInvs((await api<{ invitations: Inv[] }>("/api/invitations")).invitations);
    } catch (e) { setMsg(e instanceof Error ? e.message : "Load failed"); }
    setVenues(((await sb.from("venues").select("id,name,latitude,longitude").order("name")).data ?? []) as Venue[]);
    setEq(((await sb.from("equipment").select("id,name").order("name")).data ?? []) as Eq[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true); setMsg("");
    try { await fn(); if (done) setMsg(done); await load(); } catch (e) { setMsg(e instanceof Error ? e.message : "Failed"); }
    setBusy(false);
  };

  const upload = () => run(async () => {
    if (!file) throw new Error("Choose a file first");
    const fd = new FormData(); fd.append("file", file); fd.append("title", title || file.name); fd.append("category", category);
    const r = await api<{ chunks: number }>("/api/documents", { method: "POST", body: fd });
    setFile(null); setTitle("");
    setMsg(`Uploaded and indexed (${r.chunks} passages).`);
  });

  const tabBtn = (t: typeof tab, label: string) => <button className={`tab ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>{label}</button>;

  return (
    <div className="page">
      <h1>Admin dashboard</h1>
      <p className="sub">Manage the knowledge base, people, venues and equipment.</p>
      <div className="tabs">
        {tabBtn("documents", "Documents")}{tabBtn("users", "Users")}{tabBtn("invitations", "Invitations")}{tabBtn("venues", "Venues")}{tabBtn("equipment", "Equipment")}
      </div>
      {msg && <div className="card" style={{ marginBottom: 12 }}>{msg}</div>}

      {tab === "documents" && (
        <div className="card">
          <h2>Upload a document</h2>
          <div className="row">
            <div><label>File (PDF, DOCX, TXT, MD)</label><input type="file" accept=".pdf,.docx,.txt,.md" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
            <div><label>Title</label><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Fee schedule 2026" /></div>
          </div>
          <label>Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          <button className="btn block" disabled={busy || !file} onClick={upload}>{busy ? "Processing… this can take a minute" : "+ Upload document"}</button>
          <h2 style={{ marginTop: 20 }}>Knowledge base</h2>
          <table>
            <thead><tr><th>Title</th><th>Category</th><th>Status</th><th /></tr></thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <td>{d.title}</td><td>{d.category}</td>
                  <td><span className={`badge ${d.status}`}>{d.status}</span>{d.error && <div className="src">{d.error}</div>}</td>
                  <td><button className="btn danger" disabled={busy} onClick={() => confirm("Delete this document?") && run(() => api(`/api/documents?id=${d.id}`, { method: "DELETE" }))}>Delete</button></td>
                </tr>
              ))}
              {!docs.length && <tr><td colSpan={4}>No documents yet. Upload the first one above.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "users" && (
        <div className="card">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th /></tr></thead>
            <tbody>{users.map((u) => (
              <tr key={u.id}>
                <td>{u.full_name}</td><td>{u.email}</td><td><span className={`badge ${u.role}`}>{u.role}</span></td>
                <td style={{ width: 150 }}>
                  <button className="btn danger" style={u.role === "admin" ? undefined : { color: "var(--green-dark)", borderColor: "var(--green)" }} disabled={busy}
                    onClick={() => {
                      const role = u.role === "admin" ? "student" : "admin";
                      if (window.confirm(`Make ${u.email} ${role === "admin" ? "an administrator" : "a student"}?`))
                        run(() => api("/api/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: u.id, role }) }), "Role updated.");
                    }}>
                    {u.role === "admin" ? "Remove admin" : "Make admin"}
                  </button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      {tab === "invitations" && (
        <div className="card">
          <div className="actions" style={{ justifyContent: "space-between" }}>
            <h2>Administrator invitations</h2>
            <Link className="btn" href="/admin/invite">+ Invite administrator</Link>
          </div>
          <table>
            <thead><tr><th>Email</th><th>Status</th><th>Expires</th><th /></tr></thead>
            <tbody>{invs.map((i) => {
              const expired = i.status === "pending" && new Date(i.expires_at) < new Date();
              const status = expired ? "expired" : i.status;
              return (
                <tr key={i.id}><td>{i.email}</td><td><span className={`badge ${expired ? "revoked" : i.status}`}>{status}</span></td><td>{new Date(i.expires_at).toLocaleDateString()}</td>
                  <td style={{ width: 90 }}>{i.status === "pending" && !expired && (
                    <button className="btn danger" disabled={busy} onClick={() => window.confirm(`Revoke the invitation for ${i.email}?`) && run(() => api(`/api/invitations?id=${i.id}`, { method: "DELETE" }), "Invitation revoked.")}>Revoke</button>
                  )}</td>
                </tr>
              );
            })}
            {!invs.length && <tr><td colSpan={4}>No invitations yet.</td></tr>}</tbody>
          </table>
        </div>
      )}

      {tab === "venues" && (
        <div className="card">
          <h2>Add a venue</h2>
          <div className="row">
            <div><label>Name</label><input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
            <div><label>Description</label><input value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></div>
            <div><label>Latitude</label><input value={v.latitude} onChange={(e) => setV({ ...v, latitude: e.target.value })} placeholder="4.1500" /></div>
            <div><label>Longitude</label><input value={v.longitude} onChange={(e) => setV({ ...v, longitude: e.target.value })} placeholder="9.2930" /></div>
          </div>
          <button className="btn block" disabled={busy} onClick={() => run(async () => {
            await api("/api/venues", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) });
            setV({ name: "", description: "", latitude: "", longitude: "" });
          }, "Venue added.")}>+ Add venue</button>
          <p className="sub" style={{ marginTop: 10 }}>Tip: in Google Maps, right-click a place and click the coordinates to copy them.</p>
          <table>
            <thead><tr><th>Venue</th><th>Latitude</th><th>Longitude</th><th /></tr></thead>
            <tbody>{venues.map((x) => (
              <tr key={x.id}><td>{x.name}</td><td>{x.latitude}</td><td>{x.longitude}</td>
                <td><button className="btn danger" disabled={busy} onClick={() => window.confirm(`Delete ${x.name}?`) && run(() => api(`/api/venues?id=${x.id}`, { method: "DELETE" }))}>Delete</button></td></tr>
            ))}</tbody>
          </table>
        </div>
      )}

      {tab === "equipment" && (
        <div className="card">
          <h2>Equipment list</h2>
          <div className="composer">
            <input value={eqName} onChange={(e) => setEqName(e.target.value)} placeholder="Equipment name, e.g. 3D printer" />
            <button className="btn" disabled={busy || !eqName.trim()} onClick={() => run(async () => {
              await api("/api/equipment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: eqName }) });
              setEqName("");
            })}>Add</button>
          </div>
          <p className="sub" style={{ marginTop: 10 }}>Upload the equipment manuals under Documents with the category &quot;Equipment&quot; so the troubleshooting screen can use them.</p>
          <table><tbody>{eq.map((x) => (
            <tr key={x.id}><td>{x.name}</td><td style={{ width: 90 }}><button className="btn danger" disabled={busy} onClick={() => window.confirm(`Delete ${x.name}?`) && run(() => api(`/api/equipment?id=${x.id}`, { method: "DELETE" }))}>Delete</button></td></tr>
          ))}</tbody></table>
        </div>
      )}
    </div>
  );
}
