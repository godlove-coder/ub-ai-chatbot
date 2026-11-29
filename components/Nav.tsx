"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { useSession } from "./useSession";

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  const s = useSession();
  if (path === "/" || path === "/reset-password") return null; // these screens have their own layout
  const link = (href: string, label: string) => (
    <Link href={href} className={path.startsWith(href) ? "active" : ""}>{label}</Link>
  );
  const signOut = async () => {
    await supabaseBrowser().auth.signOut();
    sessionStorage.removeItem("ub_visitor");
    router.push("/");
  };
  return (
    <header className="topbar">
      <div className="topbar-in">
        <Link href="/chat" className="brand">UB AI</Link>
        <nav className="nav">
          {link("/chat", "Chat")}
          {link("/equipment", "Equipment help")}
          {link("/map", "Campus map")}
          {s.role === "admin" && link("/admin", "Admin dashboard")}
        </nav>
        <div className="who">
          <span>{s.email ? `${s.name ?? s.email} (${s.role})` : s.visitor ? "Visitor" : ""}</span>
          {s.email || s.visitor ? <button className="btn ghost" onClick={signOut}>{s.email ? "Sign out" : "Exit"}</button> : null}
        </div>
      </div>
    </header>
  );
}
