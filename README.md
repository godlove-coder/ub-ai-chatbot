# UB AI – UBDDC Chatbot

Next.js 14 + Supabase (Auth, PostgreSQL, pgvector, Storage) + Claude (answers) + Voyage AI (embeddings).

## Features
- Login screen: log in, create a student account, or continue as visitor
- Chat: answers only from uploaded University documents, shows the source document, says "not available" instead of inventing
- Equipment help: choose equipment, describe the fault, get steps from the manuals, "Did this solve the problem?"
- Campus map: search venues, GPS distance, directions
- Admin dashboard: upload documents (PDF/DOCX/TXT/MD), users, invitations, venues, equipment
- Invite administrator: invitation-only admin accounts

## 1. Accounts you need (all have free tiers or small pay-as-you-go)
1. Supabase project: https://supabase.com
2. Anthropic API key: https://console.anthropic.com
3. Voyage AI API key: https://dash.voyageai.com

## 2. Database (already done for project ub-ai-chatbot)
The schema is already applied to your Supabase project. Copy `.env.local.example` to `.env.local`, then paste the service_role, Anthropic and Voyage keys.

For a different project:
Supabase -> SQL Editor -> paste `supabase/schema.sql` -> Run.
Then make yourself the first administrator (replace the e-mail) and run:

    insert into public.admin_invitations (email) values ('you@example.com');

Sign up in the app with that e-mail and you become an administrator.
(For quick testing turn off "Confirm email" in Supabase -> Authentication -> Providers -> Email.)

## 3. Run locally
    cp .env.example .env.local     # fill in the keys
    npm install
    npm run dev                    # http://localhost:3000

## 4. First use
1. Log in as administrator -> Admin dashboard -> Documents -> upload a real document (e.g. the fee schedule).
2. Wait until its status is "ready".
3. Open Chat and ask a question from that document.
4. Venues: correct the starter coordinates (they are approximate).

## Deploy
Push to GitHub, import in Vercel, add the same variables from `.env.example` in Project Settings -> Environment Variables.

## Notes
- Scanned PDFs (images) contain no text; run OCR first.
- Never put `SUPABASE_SERVICE_ROLE_KEY` in client code. It is used only in `app/api/*` and `lib/supabase-server.ts`.
- If you change the embedding model, the `vector(1024)` size in `schema.sql` must match and documents must be re-uploaded.
