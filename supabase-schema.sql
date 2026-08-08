-- ============================================================
-- SomtoNice Digital College admin portal — Supabase backend
-- Run this once in the Supabase SQL Editor (Project → SQL Editor → New query).
-- Safe to re-run: uses IF NOT EXISTS / DROP+CREATE for policies.
-- ============================================================

-- ---------- staff (create if it doesn't already exist) ----------
create table if not exists public.staff (
  id text primary key,
  name text not null,
  position text not null default '',
  department text not null default '',
  qualification text not null default '',
  email text not null default '',
  phone text not null default '',
  bio text not null default '',
  photo text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.staff enable row level security;

drop policy if exists "staff_select" on public.staff;
create policy "staff_select" on public.staff for select using (true);
drop policy if exists "staff_insert" on public.staff;
create policy "staff_insert" on public.staff for insert with check (true);
drop policy if exists "staff_update" on public.staff;
create policy "staff_update" on public.staff for update using (true);
drop policy if exists "staff_delete" on public.staff;
create policy "staff_delete" on public.staff for delete using (true);

-- ---------- results ----------
create table if not exists public.results (
  id text primary key,
  student_name text not null,
  admission_no text not null,
  portal_pin text not null,
  class_name text not null,
  session text not null,
  term text not null,
  subjects jsonb not null default '[]'::jsonb,
  teacher_remark text not null default '',
  principal_remark text not null default '',
  status text not null default 'draft',
  date_created date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_results_admission_pin on public.results (admission_no, portal_pin);

alter table public.results enable row level security;

drop policy if exists "results_select" on public.results;
create policy "results_select" on public.results for select using (true);
drop policy if exists "results_insert" on public.results;
create policy "results_insert" on public.results for insert with check (true);
drop policy if exists "results_update" on public.results;
create policy "results_update" on public.results for update using (true);
drop policy if exists "results_delete" on public.results;
create policy "results_delete" on public.results for delete using (true);

-- ---------- site_content (key/value store for Settings + Hero section) ----------
create table if not exists public.site_content (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.site_content enable row level security;

drop policy if exists "site_content_select" on public.site_content;
create policy "site_content_select" on public.site_content for select using (true);
drop policy if exists "site_content_insert" on public.site_content;
create policy "site_content_insert" on public.site_content for insert with check (true);
drop policy if exists "site_content_update" on public.site_content;
create policy "site_content_update" on public.site_content for update using (true);

-- ---------- starter data (only inserted if missing) ----------
insert into public.site_content (key, value)
values (
  'settings',
  '{"meetingEmail":"admissions@somtonicedigitalcollege.edu.ng","meetingButtonText":"Schedule a Meeting","autoResponse":false}'::jsonb
)
on conflict (key) do nothing;

insert into public.site_content (key, value)
values (
  'hero',
  '{"eyebrow":"SomtoNice Digital College · Est. 2010","headline":"Building Future Leaders","subheadings":["Raising Tomorrow''s Leaders","Academic Excellence With Character","Preparing Students For Global Success","Building Leaders Through Discipline","Knowledge · Integrity · Excellence"],"primaryBtnText":"Apply Now","primaryBtnLink":"#admissions","secondaryBtnText":"Explore Our School","secondaryBtnLink":"#about","backgroundImage":""}'::jsonb
)
on conflict (key) do nothing;

insert into public.results (id, student_name, admission_no, portal_pin, class_name, session, term, subjects, teacher_remark, principal_remark, status, date_created)
values (
  'R001', 'Kelechi Anyanwu', 'SDC240012', '4821', 'SS3', '2025/2026', 'First Term',
  '[{"subject":"Mathematics","ca":38,"exam":55},{"subject":"English Language","ca":35,"exam":58},{"subject":"Biology","ca":33,"exam":60}]'::jsonb,
  'An outstanding, consistent student.', 'Keep up the excellent work.', 'published', '2026-01-14'
)
on conflict (id) do nothing;

insert into public.results (id, student_name, admission_no, portal_pin, class_name, session, term, subjects, teacher_remark, principal_remark, status, date_created)
values (
  'R002', 'Chiamaka Umeh', 'SDC240045', '7395', 'SS2', '2025/2026', 'First Term',
  '[{"subject":"Literature","ca":36,"exam":52},{"subject":"Government","ca":30,"exam":48},{"subject":"English Language","ca":34,"exam":55}]'::jsonb,
  'Good progress this term.', 'Encourage more class participation.', 'draft', '2026-01-20'
)
on conflict (id) do nothing;

-- ============================================================
-- SECURITY NOTE:
-- These policies are permissive (any request using the public "anon" key
-- can read/write) because the admin panel authenticates with Firebase, not
-- Supabase Auth — Supabase's row-level security has no way to tell an admin
-- request apart from any other visitor's browser calling the same anon key.
-- This matches the trust model this project already used for the `staff`
-- table. It means anyone who opens devtools and finds the anon key could, in
-- theory, read/write these tables directly, bypassing the admin login UI.
-- Real protection would require a small server-side function that verifies
-- the Firebase login before writing (e.g. a Supabase Edge Function) — out of
-- scope for this static-site setup, but worth doing before handling
-- sensitive real student data at scale.
-- ============================================================
