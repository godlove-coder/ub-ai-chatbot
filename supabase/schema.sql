-- UB AI / UBDDC Chatbot database. Run once in Supabase: SQL Editor -> New query -> paste -> Run.
create extension if not exists vector with schema extensions;

-- ---------- tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  role text not null default 'student' check (role in ('student','visitor','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.admin_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  invited_by uuid references public.profiles(id) on delete set null,
  token uuid not null default gen_random_uuid(),
  status text not null default 'pending' check (status in ('pending','accepted','revoked')),
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now()
);
create index if not exists admin_invitations_email_idx on public.admin_invitations (lower(email));

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'General',
  file_path text,
  uploaded_by uuid references public.profiles(id) on delete set null,
  status text not null default 'processing' check (status in ('processing','ready','failed')),
  error text,
  created_at timestamptz not null default now()
);

create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  chunk_index int not null,
  content text not null,
  embedding extensions.vector(1024)
);
create index if not exists document_chunks_doc_idx on public.document_chunks (document_id);
create index if not exists document_chunks_embedding_idx on public.document_chunks using hnsw (embedding extensions.vector_cosine_ops);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,   -- null for visitors
  title text,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender text not null check (sender in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_conv_idx on public.messages (conversation_id, created_at);

create table if not exists public.message_sources (
  message_id uuid not null references public.messages(id) on delete cascade,
  chunk_id uuid not null references public.document_chunks(id) on delete cascade,
  similarity_score real,
  primary key (message_id, chunk_id)
);

create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  latitude double precision not null,
  longitude double precision not null,
  created_by uuid references public.profiles(id) on delete set null
);

create table if not exists public.equipment (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

-- ---------- helper functions ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- New sign-ups become students; an e-mail with a pending invitation becomes an administrator.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv uuid; new_role text := 'student';
begin
  select id into inv from public.admin_invitations
   where lower(email) = lower(new.email) and status = 'pending' and expires_at > now()
   order by created_at desc limit 1;
  if inv is not null then
    new_role := 'admin';
    update public.admin_invitations set status = 'accepted' where id = inv;
  end if;
  insert into public.profiles (id, full_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), new.email, new_role);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Similarity search used by the chatbot (cosine similarity, 1 = identical).
create or replace function public.match_chunks(
  query_embedding extensions.vector(1024), match_count int default 5,
  min_similarity float default 0.3, filter_category text default null)
returns table (id uuid, document_id uuid, title text, category text, content text, similarity float)
language sql stable set search_path = public, extensions as $$
  select c.id, c.document_id, d.title, d.category, c.content,
         1 - (c.embedding <=> query_embedding) as similarity
  from public.document_chunks c
  join public.documents d on d.id = c.document_id
  where d.status = 'ready'
    and (filter_category is null or d.category = filter_category)
    and 1 - (c.embedding <=> query_embedding) >= min_similarity
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.admin_invitations enable row level security;
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.message_sources enable row level security;
alter table public.venues enable row level security;
alter table public.equipment enable row level security;

create policy "own profile or admin" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "admins manage invitations" on public.admin_invitations for all using (public.is_admin()) with check (public.is_admin());
create policy "admins manage documents" on public.documents for all using (public.is_admin()) with check (public.is_admin());
create policy "admins read chunks" on public.document_chunks for select using (public.is_admin());
create policy "own conversations" on public.conversations for select using (user_id = auth.uid() or public.is_admin());
create policy "own messages" on public.messages for select using (
  exists (select 1 from public.conversations c where c.id = conversation_id and (c.user_id = auth.uid() or public.is_admin())));
create policy "own sources" on public.message_sources for select using (
  exists (select 1 from public.messages m join public.conversations c on c.id = m.conversation_id
          where m.id = message_id and (c.user_id = auth.uid() or public.is_admin())));
create policy "everyone reads venues" on public.venues for select using (true);
create policy "admins manage venues" on public.venues for all using (public.is_admin()) with check (public.is_admin());
create policy "everyone reads equipment" on public.equipment for select using (true);
create policy "admins manage equipment" on public.equipment for all using (public.is_admin()) with check (public.is_admin());

-- ---------- private storage bucket for uploaded documents ----------
insert into storage.buckets (id, name, public) values ('documents', 'documents', false) on conflict do nothing;

-- ---------- starter data (edit in the admin dashboard) ----------
insert into public.equipment (name) values
  ('Projector'), ('Optic fibre splicer'), ('Network switch'), ('Router'), ('Desktop computer'), ('Printer')
on conflict do nothing;

insert into public.venues (name, description, latitude, longitude) values
  ('Digital Development Center (DDC)', 'Approximate position - an administrator should correct it.', 4.1500, 9.2930),
  ('Amphitheatre', 'Approximate position - an administrator should correct it.', 4.1490, 9.2915),
  ('Library', 'Approximate position - an administrator should correct it.', 4.1485, 9.2925),
  ('College of Technology (COT)', 'Approximate position - an administrator should correct it.', 4.1510, 9.2940)
on conflict do nothing;

-- ---------- FIRST ADMINISTRATOR ----------
-- Before you sign up with your own e-mail, run (replace the address):
--   insert into public.admin_invitations (email) values ('you@example.com');
-- When you create the account with that e-mail you become an administrator.

revoke execute on function public.handle_new_user() from public, anon, authenticated;
