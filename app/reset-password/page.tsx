"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";

// Reached from the password reset e-mail (via /auth/callback, which has already signed the person in).
export default function ResetPassword() {
  const router = useRouter();
  const [ready, setReady] = useState<"checking" | "yes" | "no">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabaseBrowser().auth.getSession().then(({ data }) => setReady(data.session ? "yes" : "no"));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setMsg({ kind: "error", text: "The two passwords do not match." });
    setBusy(true); setMsg(null);
    const sb = supabaseBrowser();
    const { error } = await sb.auth.updateUser({ password });
    if (error) { setMsg({ kind: "error", text: error.message }); setBusy(false); return; }
    // Sign out so they prove the new password works, then show the confirmation on the login page.
    await sb.auth.signOut();
    router.push("/?reset=done");
  };

  return (
    <div className="login">
      <h1>UB AI</h1>
      <p className="sub">Choose a new password</p>
      <form className="card" onSubmit={save}>
        {ready === "checking" && <div className="sub">Checking your reset link…</div>}
        {ready === "no" && (<>
          <div className="notice error">This reset link has expired or was opened in a different browser from the one you requested it in.</div>
          <button type="button" className="btn block" onClick={() => router.push("/")}>Request a new link</button>
        </>)}
        {ready === "yes" && (<>
          <label>New password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required autoFocus />
          <label>Confirm new password</label>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={6} required />
          {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
          <button className="btn block" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
        </>)}
      </form>
    </div>
  );
}
