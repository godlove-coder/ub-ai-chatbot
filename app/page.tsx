"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Coming back from the confirmation e-mail (see app/auth/callback/route.ts).
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("confirm");
    if (c === "ok") setMsg({ kind: "ok", text: "Your e-mail is confirmed. Log in below." });
    if (c === "failed") setMsg({ kind: "error", text: "That confirmation link has expired or was already used. Try logging in; if that fails, create the account again." });
    if (c) window.history.replaceState(null, "", "/");
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const sb = supabaseBrowser();
    // Invited administrators land on the dashboard, everyone else on the chat.
    const goHome = async (userId: string) => {
      const { data: p } = await sb.from("profiles").select("role").eq("id", userId).maybeSingle();
      sessionStorage.removeItem("ub_visitor");
      // No router.refresh(): it re-ran every server check a second time and doubled the wait.
      router.push(p?.role === "admin" ? "/admin" : "/chat");
    };
    try {
      if (mode === "signup") {
        const { data, error } = await sb.auth.signUp({ email: email.trim(), password, options: {
          data: { full_name: name.trim() },
          // The confirmation link comes back to this app, which finishes the sign-in.
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        } });
        if (error) setMsg({ kind: "error", text: error.message });
        else if (data.user && data.user.identities?.length === 0)
          // Supabase returns a user with no identities when the e-mail is already registered.
          setMsg({ kind: "error", text: "An account with this e-mail already exists. Log in instead (confirm your e-mail first if you have not)." });
        else if (!data.session) {
          setMsg({ kind: "ok", text: `Account created. We sent a confirmation link to ${email.trim()}. Open it (check your spam folder too), then come back and log in.` });
          setMode("login"); setPassword("");
        }
        else await goHome(data.session.user.id);
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
        if (error) setMsg({ kind: "error", text: error.message });
        else await goHome(data.user.id);
      }
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof Error ? err.message : "Could not reach the server. Check your connection." });
    }
    setBusy(false);
  };

  return (
    <div className="login">
      <h1>UB AI</h1>
      <p className="sub">University of Buea assistant · Digital Development Center</p>
      <form className="card" onSubmit={submit}>
        {mode === "signup" && (<><label>Full name</label><input value={name} onChange={(e) => setName(e.target.value)} required /></>)}
        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" required />
        <label>Password</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" minLength={6} required />
        {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
        <button className="btn block" disabled={busy}>
          {busy ? (mode === "login" ? "Logging in…" : "Creating account…") : mode === "login" ? "Log in" : "Create student account"}
        </button>
        <button type="button" className="btn ghost block" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMsg(null); }}>
          {mode === "login" ? "Create student account" : "I already have an account"}
        </button>
        <button type="button" className="btn ghost block" onClick={() => { sessionStorage.setItem("ub_visitor", "1"); router.push("/chat"); }}>
          Continue as visitor
        </button>
      </form>
    </div>
  );
}
