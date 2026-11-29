import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Keeps the Supabase session cookie fresh and sends signed-out people away from /admin.
export async function middleware(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) {
    // Without these the Supabase client throws and every page fails with a bare 500.
    return new NextResponse(
      "Setup problem: NEXT_PUBLIC_SUPABASE_URL and/or NEXT_PUBLIC_SUPABASE_ANON_KEY are not set for this deployment. " +
      "Add them in Vercel (Settings -> Environment Variables, tick Production), then redeploy.",
      { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } }
    );
  }
  // When a redirect URL is not on Supabase's allow-list, the e-mail link lands on the Site URL ("/") with
  // ?code=... instead of on /auth/callback. Forward it there so sign-in and password reset still work.
  const p = req.nextUrl;
  if (p.pathname === "/" && (p.searchParams.has("code") || p.searchParams.has("token_hash"))) {
    const cb = p.clone();
    cb.pathname = "/auth/callback";
    return NextResponse.redirect(cb);
  }
  try {
    return await refresh(req, url, key);
  } catch (err) {
    // A Supabase hiccup should not take the whole site down; the admin layout still checks access.
    console.error("middleware: session refresh failed", err);
    return NextResponse.next({ request: req });
  }
}

async function refresh(req: NextRequest, url: string, key: string) {
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  // getSession reads the cookie and only calls Supabase when the token has expired, so page
  // changes no longer wait on a network round trip. It is only a fast first check: the admin
  // layout and every API route still verify the user with getUser() before doing anything.
  const { data } = await sb.auth.getSession();
  if (!data.session && req.nextUrl.pathname.startsWith("/admin")) {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|api/).*)"] };
