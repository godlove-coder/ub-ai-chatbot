"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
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
    const r = new URLSearchParams(window.location.search).get("reset");
    if (r === "failed") setMsg({ kind: "error", text: "That password reset link has expired or was opened in a different browser. Request a new one below and open it on this device." });
    if (r === "done") setMsg({ kind: "ok", text: "Your password has been changed. Log in with the new password." });
    if (c || r) window.history.replaceState(null, "", "/");
  }, []);

  const sendReset = async () => {
    // Remember the reset in this browser for an hour. If the redirect URL is not on Supabase's allow-list,
    // Supabase drops ?flow=reset and sends the link to the Site URL; this cookie still tells the callback.
    document.cookie = "ub_reset=1; path=/; max-age=3600; samesite=lax";
    const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email.trim(), {
      // The e-mail link signs them in via /auth/callback, which then opens the new-password page.
      redirectTo: `${window.location.origin}/auth/callback?flow=reset`,
    });
    // Same message whether or not the address has an account, so nobody can probe for accounts.
    if (error && !/rate|seconds/i.test(error.message)) setMsg({ kind: "error", text: error.message });
    // Supabase's built-in mailer sends only a few e-mails per hour for the whole project (not per person).
    else if (error) setMsg({ kind: "error", text: "Too many e-mails have been sent from UB AI in the last hour. Please try again later. If you already received a reset e-mail, use the link in it." });
    else setMsg({ kind: "ok", text: `If an account exists for ${email.trim()}, a password reset link is on its way. Check your inbox and spam folder, and open the link on this device.` });
  };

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
      if (mode === "forgot") await sendReset();
      else if (mode === "signup") {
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
        {mode !== "forgot" && (<>
          <label>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" minLength={6} required />
        </>)}
        {mode === "login" && (
          <button type="button" className="link-btn" onClick={() => { setMode("forgot"); setMsg(null); }}>Forgot password?</button>
        )}
        {mode === "forgot" && <p className="sub" style={{ margin: "8px 0 0" }}>Enter your account e-mail and we will send you a link to choose a new password.</p>}
        {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
        <button className="btn block" disabled={busy}>
          {busy
            ? { login: "Logging in…", signup: "Creating account…", forgot: "Sending…" }[mode]
            : { login: "Log in", signup: "Create student account", forgot: "Send reset link" }[mode]}
        </button>
        <button type="button" className="btn ghost block" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMsg(null); }}>
          {mode === "login" ? "Create student account" : "Back to log in"}
        </button>
        <button type="button" className="btn ghost block" onClick={() => { sessionStorage.setItem("ub_visitor", "1"); router.push("/chat"); }}>
          Continue as visitor
        </button>
      </form>
    </div>
  );
}
