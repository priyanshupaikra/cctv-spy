-- ==============================================================================
-- School Class Live View - Initial Database Schema
-- ==============================================================================

create extension if not exists "pgcrypto";

-- 1. Schools
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now()
);

-- 2. User Profiles (links auth.users to a school + role)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  role text not null check (role in ('admin', 'parent')),
  full_name text not null default '',
  created_at timestamptz not null default now()
);

-- 3. Classes (each class has an abstract stream_path + viewing window)
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  stream_path text not null unique,
  publish_username text not null,
  publish_password text not null,
  view_start time not null default '08:30:00',
  view_end time not null default '15:30:00',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 4. Students
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  name text not null,
  roll_number text,
  created_at timestamptz not null default now()
);

-- 5. Parents
create table if not exists public.parents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid unique references auth.users(id) on delete set null,
  phone text,
  email text,
  name text not null,
  created_at timestamptz not null default now()
);

-- 6. Parent <-> Student links (many-to-many)
create table if not exists public.parent_students (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (parent_id, student_id)
);

-- 7. Parental Consents (recorded once per parent + student + version)
create table if not exists public.consents (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  accepted_at timestamptz not null default now(),
  consent_version text not null default 'v1.0',
  unique (parent_id, student_id, consent_version)
);

-- 8. View Logs (audit trail of who watched which class and when)
create table if not exists public.view_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  parent_id uuid not null references public.parents(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

-- 9. App Settings (global key/value config, including test_mode)
-- WARNING: Set test_mode -> {"enabled": false} before real school use!
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

-- Helpful indexes for common queries
create index if not exists idx_students_class_id on public.students(class_id);
create index if not exists idx_parent_students_parent_id on public.parent_students(parent_id);
create index if not exists idx_parent_students_student_id on public.parent_students(student_id);
create index if not exists idx_consents_parent_student on public.consents(parent_id, student_id);
create index if not exists idx_view_logs_school_started on public.view_logs(school_id, started_at desc);
create index if not exists idx_view_logs_parent on public.view_logs(parent_id, started_at desc);
