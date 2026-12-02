-- ==============================================================================
-- School Class Live View - Row Level Security (RLS) Policies
-- ==============================================================================
-- Every table has RLS enabled:
--   - Parents can ONLY read their own children, their classes, their own
--     consents, and their own view logs.
--   - Admins can manage everything within their own school.
--   - When app_settings.test_mode is enabled, parents can list all classes
--     for testing (turn OFF before real use!).
-- ==============================================================================

-- Helper functions (SECURITY DEFINER so RLS checks don't recurse)
create or replace function public.auth_school_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select school_id from public.profiles where id = auth.uid() limit 1;
$$;

create or replace function public.is_school_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.current_parent_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.parents where user_id = auth.uid() limit 1;
$$;

create or replace function public.is_test_mode()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select (value->>'enabled')::boolean from public.app_settings where key = 'test_mode'),
    false
  );
$$;

-- Enable RLS on all tables
alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.parents enable row level security;
alter table public.parent_students enable row level security;
alter table public.consents enable row level security;
alter table public.view_logs enable row level security;
alter table public.app_settings enable row level security;

-- 1. schools
create policy "Users can view their own school"
  on public.schools for select
  to authenticated
  using (id = public.auth_school_id());

create policy "Admins can update their own school"
  on public.schools for update
  to authenticated
  using (id = public.auth_school_id() and public.is_school_admin())
  with check (id = public.auth_school_id() and public.is_school_admin());

-- 2. profiles
create policy "Users can view own profile"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or (school_id = public.auth_school_id() and public.is_school_admin()));

create policy "Admins can manage school profiles"
  on public.profiles for all
  to authenticated
  using (school_id = public.auth_school_id() and public.is_school_admin())
  with check (school_id = public.auth_school_id() and public.is_school_admin());

-- 3. classes
create policy "Admins can manage school classes"
  on public.classes for all
  to authenticated
  using (school_id = public.auth_school_id() and public.is_school_admin())
  with check (school_id = public.auth_school_id() and public.is_school_admin());

create policy "Parents can view their children's classes (or all in test_mode)"
  on public.classes for select
  to authenticated
  using (
    school_id = public.auth_school_id()
    and (
      public.is_test_mode()
      or exists (
        select 1
        from public.students s
        join public.parent_students ps on ps.student_id = s.id
        where s.class_id = classes.id
          and ps.parent_id = public.current_parent_id()
      )
    )
  );

-- 4. students
create policy "Admins can manage school students"
  on public.students for all
  to authenticated
  using (school_id = public.auth_school_id() and public.is_school_admin())
  with check (school_id = public.auth_school_id() and public.is_school_admin());

create policy "Parents can view their own children"
  on public.students for select
  to authenticated
  using (
    exists (
      select 1 from public.parent_students ps
      where ps.student_id = students.id
        and ps.parent_id = public.current_parent_id()
    )
  );

-- 5. parents
create policy "Admins can manage school parents"
  on public.parents for all
  to authenticated
  using (school_id = public.auth_school_id() and public.is_school_admin())
  with check (school_id = public.auth_school_id() and public.is_school_admin());

create policy "Parents can view own parent record"
  on public.parents for select
  to authenticated
  using (user_id = auth.uid());

-- 6. parent_students
create policy "Admins can manage parent_students in their school"
  on public.parent_students for all
  to authenticated
  using (
    public.is_school_admin()
    and exists (
      select 1 from public.students s
      where s.id = parent_students.student_id
        and s.school_id = public.auth_school_id()
    )
  )
  with check (
    public.is_school_admin()
    and exists (
      select 1 from public.students s
      where s.id = parent_students.student_id
        and s.school_id = public.auth_school_id()
    )
  );

create policy "Parents can view own parent_students links"
  on public.parent_students for select
  to authenticated
  using (parent_id = public.current_parent_id());

-- 7. consents
create policy "Admins can view school consents"
  on public.consents for select
  to authenticated
  using (
    public.is_school_admin()
    and exists (
      select 1 from public.students s
      where s.id = consents.student_id
        and s.school_id = public.auth_school_id()
    )
  );

create policy "Parents can view own consents"
  on public.consents for select
  to authenticated
  using (parent_id = public.current_parent_id());

create policy "Parents can insert own consents"
  on public.consents for insert
  to authenticated
  with check (
    parent_id = public.current_parent_id()
    and exists (
      select 1 from public.parent_students ps
      where ps.parent_id = consents.parent_id
        and ps.student_id = consents.student_id
    )
  );

-- 8. view_logs
create policy "Admins can view school view_logs"
  on public.view_logs for select
  to authenticated
  using (school_id = public.auth_school_id() and public.is_school_admin());

create policy "Parents can view own view_logs"
  on public.view_logs for select
  to authenticated
  using (parent_id = public.current_parent_id());

create policy "Parents can update ended_at on own view_logs"
  on public.view_logs for update
  to authenticated
  using (parent_id = public.current_parent_id())
  with check (parent_id = public.current_parent_id());

-- 9. app_settings
create policy "Authenticated users can read app_settings"
  on public.app_settings for select
  to authenticated
  using (true);

create policy "Admins can manage app_settings"
  on public.app_settings for all
  to authenticated
  using (public.is_school_admin())
  with check (public.is_school_admin());
