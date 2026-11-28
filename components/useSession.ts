"use client";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase-browser";

export type Session = { loading: boolean; email: string | null; name: string | null; role: "student" | "visitor" | "admin" | null; visitor: boolean };

// One shared session for the whole tab. The top bar and every page read the same value,
// so moving between pages does not repeat the Supabase lookups.
let current: Session = { loading: true, email: null, name: null, role: null, visitor: false };
const listeners = new Set<(s: Session) => void>();
let started = false;
let lastUserId: string | null | undefined;

const publish = (s: Session) => { current = s; listeners.forEach((fn) => fn(s)); };

async function apply(user: User | null) {
  if (!user) { lastUserId = null; publish({ loading: false, email: null, name: null, role: null, visitor: false }); return; }
  if (user.id === lastUserId && !current.loading) return; // token refresh: nothing changed
  lastUserId = user.id;
  const { data: p } = await supabaseBrowser().from("profiles").select("role,full_name").eq("id", user.id).maybeSingle();
  publish({ loading: false, email: user.email ?? null, name: p?.full_name ?? null, role: (p?.role as Session["role"]) ?? "student", visitor: false });
}

function start() {
  if (started) return;
  started = true;
  // INITIAL_SESSION fires straight away from the stored session (no network call).
  // The callback is deferred with setTimeout: calling Supabase from inside it can stall the auth client.
  supabaseBrowser().auth.onAuthStateChange((_event, session) => { setTimeout(() => apply(session?.user ?? null), 0); });
}

export function useSession(): Session {
  const [s, setS] = useState<Session>(current);
  useEffect(() => {
    listeners.add(setS);
    setS(current);
    start();
    return () => { listeners.delete(setS); };
  }, []);
  // Visitor mode lives in sessionStorage and can change without an auth event, so read it on each render.
  const visitor = !s.loading && !s.email && typeof window !== "undefined" && sessionStorage.getItem("ub_visitor") === "1";
  return { ...s, visitor };
}
