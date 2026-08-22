-- ============================================================
-- SomtoNice Digital College admin portal — Supabase backend
-- Run this once in the Supabase SQL Editor (Project → SQL Editor → New query).
-- Safe to re-run: uses IF NOT EXISTS / DROP+CREATE for policies.
--
-- IMPORTANT — the admin panel now signs in via Supabase Auth (not Firebase).
-- Two kinds of accounts use this same Supabase Auth mechanism:
--   - Admins: full access to admin/Login.html → dashboard/staff/results/
--     settings/announcements/attendance.
--   - Staff: admin/StaffLogin.html → clock-in/clock-out only.
-- Both are just "authenticated" as far as Supabase Auth is concerned, so the
-- write policies below don't check auth.role() = 'authenticated' (that would
-- let a staff account write admin data too) — they check a custom
-- `app_metadata.role = 'admin'` claim instead. That claim can only be set
-- via SQL/service-role (never by the user themselves), which is what makes
-- it safe to trust for authorization.
--
-- Setup steps:
--   1. Supabase Dashboard → Authentication → Users → Add user, for each
--      admin and each staff member (email + password, "Auto Confirm User"
--      checked so no email confirmation step is needed).
--   2. Run this to grant admin access to a user you just created:
--
--        update auth.users
--        set raw_app_meta_data = raw_app_meta_data || jsonb_build_object('role', 'admin')
--        where email = 'REPLACE_WITH_ADMIN_EMAIL';
--
--      Staff accounts need no update — anyone without the 'admin' role is
--      automatically staff-only (can sign in and clock in/out, but cannot
--      write to staff/results/announcements/settings).
--   3. If you change a user's role after they've already logged in, they
--      need to log out and back in — the role is baked into their session
--      token at sign-in time, not re-checked live.
--
-- Staff self-registration (admin/StaffRegister.html):
-- A teacher creates their own login there via supabase.auth.signUp(), which
-- only needs the public anon key — no service-role key required. By default
-- Supabase requires the user to click an email confirmation link before they
-- can sign in. If you'd rather they be able to sign in immediately after
-- registering (and just wait on admin approval instead), turn that off at
-- Authentication → Providers → Email → "Confirm email".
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

-- Links a staff profile row to a real Supabase Auth login (for the staff
-- panel — clock in/out, results, CBT exams) and tracks admin approval.
-- account_status: 'none' (profile-only, no login — the default for staff
-- added directly by an admin), 'pending' (self-registered, awaiting admin
-- approval), 'approved' (active staff login), 'suspended' (access revoked).
alter table public.staff add column if not exists auth_user_id uuid references auth.users(id);
alter table public.staff add column if not exists account_status text not null default 'none';
create unique index if not exists idx_staff_auth_user_id on public.staff (auth_user_id) where auth_user_id is not null;

-- Helper: true for admins, and for staff accounts an admin has approved.
-- Used by tables both roles can write to (results, CBT exams). Tables only
-- admins should write to (staff, announcements, site_content) check the
-- admin claim directly instead of using this.
create or replace function public.is_admin_or_approved_staff()
returns boolean
language sql
stable
as $$
  select (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or exists (
      select 1 from public.staff
      where auth_user_id = auth.uid() and account_status = 'approved'
    );
$$;

alter table public.staff enable row level security;

drop policy if exists "staff_select" on public.staff;
create policy "staff_select" on public.staff for select using (true);
drop policy if exists "staff_insert" on public.staff;
create policy "staff_insert" on public.staff for insert with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
drop policy if exists "staff_self_register" on public.staff;
create policy "staff_self_register" on public.staff for insert
  with check (auth.uid() = auth_user_id and account_status = 'pending');
drop policy if exists "staff_update" on public.staff;
create policy "staff_update" on public.staff for update using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
drop policy if exists "staff_delete" on public.staff;
create policy "staff_delete" on public.staff for delete using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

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
create policy "results_insert" on public.results for insert with check (public.is_admin_or_approved_staff());
drop policy if exists "results_update" on public.results;
create policy "results_update" on public.results for update using (public.is_admin_or_approved_staff());
drop policy if exists "results_delete" on public.results;
create policy "results_delete" on public.results for delete using (public.is_admin_or_approved_staff());

-- ---------- cbt_exams / cbt_questions (staff-authored CBT tests) ----------
-- Teacher-authoring only for now — no student-facing take-exam flow yet, so
-- reads are restricted to signed-in users (admin or staff), not public, to
-- avoid exposing correct answers before that flow exists.
create table if not exists public.cbt_exams (
  id text primary key,
  title text not null,
  subject text not null default '',
  class_name text not null default '',
  duration_minutes integer not null default 30,
  start_at timestamptz,
  end_at timestamptz,
  status text not null default 'draft',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cbt_exams enable row level security;

drop policy if exists "cbt_exams_select" on public.cbt_exams;
create policy "cbt_exams_select" on public.cbt_exams for select using (auth.role() = 'authenticated');
drop policy if exists "cbt_exams_insert" on public.cbt_exams;
create policy "cbt_exams_insert" on public.cbt_exams for insert with check (public.is_admin_or_approved_staff());
drop policy if exists "cbt_exams_update" on public.cbt_exams;
create policy "cbt_exams_update" on public.cbt_exams for update using (public.is_admin_or_approved_staff());
drop policy if exists "cbt_exams_delete" on public.cbt_exams;
create policy "cbt_exams_delete" on public.cbt_exams for delete using (public.is_admin_or_approved_staff());

create table if not exists public.cbt_questions (
  id text primary key,
  exam_id text not null references public.cbt_exams(id) on delete cascade,
  question_text text not null,
  options jsonb not null default '[]'::jsonb,
  correct_option_index integer not null default 0,
  points integer not null default 1,
  order_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cbt_questions_exam_id on public.cbt_questions (exam_id);

alter table public.cbt_questions enable row level security;

drop policy if exists "cbt_questions_select" on public.cbt_questions;
create policy "cbt_questions_select" on public.cbt_questions for select using (auth.role() = 'authenticated');
drop policy if exists "cbt_questions_insert" on public.cbt_questions;
create policy "cbt_questions_insert" on public.cbt_questions for insert with check (public.is_admin_or_approved_staff());
drop policy if exists "cbt_questions_update" on public.cbt_questions;
create policy "cbt_questions_update" on public.cbt_questions for update using (public.is_admin_or_approved_staff());
drop policy if exists "cbt_questions_delete" on public.cbt_questions;
create policy "cbt_questions_delete" on public.cbt_questions for delete using (public.is_admin_or_approved_staff());

-- ---------- announcements ----------
create table if not exists public.announcements (
  id text primary key,
  title text not null,
  body text not null default '',
  announcement_date date not null default current_date,
  link_text text not null default '',
  link_url text not null default '',
  status text not null default 'published',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.announcements enable row level security;

drop policy if exists "announcements_select" on public.announcements;
create policy "announcements_select" on public.announcements for select using (true);
drop policy if exists "announcements_insert" on public.announcements;
create policy "announcements_insert" on public.announcements for insert with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
drop policy if exists "announcements_update" on public.announcements;
create policy "announcements_update" on public.announcements for update using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
drop policy if exists "announcements_delete" on public.announcements;
create policy "announcements_delete" on public.announcements for delete using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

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
create policy "site_content_insert" on public.site_content for insert with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
drop policy if exists "site_content_update" on public.site_content;
create policy "site_content_update" on public.site_content for update using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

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
  '{"eyebrow":"SomtoNice Digital College · Est. 2010","headline":"Building Future Leaders","subheadings":["Raising Tomorrow''s Leaders","Academic Excellence With Character","Preparing Students For Global Success","Building Leaders Through Discipline","Knowledge · Integrity · Excellence"],"primaryBtnText":"Apply Now","primaryBtnLink":"#admissions","secondaryBtnText":"Explore Our School","secondaryBtnLink":"#about","backgroundImages":[]}'::jsonb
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

insert into public.announcements (id, title, body, announcement_date, link_text, link_url, status)
values ('AN001', 'Term Break Schedule Released', 'Term break will begin on August 12. Boarding students should check the parent portal for departure times.', '2026-08-01', 'Read', '#', 'published')
on conflict (id) do nothing;

insert into public.announcements (id, title, body, announcement_date, link_text, link_url, status)
values ('AN002', 'Parents'' Evening — RSVP', 'Join us for Parents'' Evening on September 3. Please RSVP using the form sent to your email.', '2026-07-20', 'RSVP', '#', 'published')
on conflict (id) do nothing;

insert into public.announcements (id, title, body, announcement_date, link_text, link_url, status)
values ('AN003', 'New Transport Routes', 'We have added two new bus routes for the upcoming term — check the transport page for maps and pickup times.', '2026-07-10', 'Details', '#', 'published')
on conflict (id) do nothing;

-- ============================================================
-- SECURITY NOTE:
-- Reads (select) on staff/results/announcements/site_content are open to
-- everyone (anon + authenticated) — needed for the public homepage, staff
-- grid, and student result checker. cbt_exams/cbt_questions reads are
-- restricted to signed-in users only (no public "take exam" flow exists
-- yet, so there's no reason to expose correct answers anonymously).
-- Writes: staff/announcements/site_content require `app_metadata.role =
-- 'admin'`. results/cbt_exams/cbt_questions additionally allow an approved
-- staff account via public.is_admin_or_approved_staff() — a pending or
-- suspended account can sign in but every write attempt is rejected by RLS.
-- Don't forget to create + tag the admin user(s) — see the setup steps at
-- the top of this file.
-- ============================================================
