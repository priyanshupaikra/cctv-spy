-- Fix infinite recursion between students and parent_students RLS policies
-- (students policy queries parent_students, whose admin policy queried students).

create or replace function public.student_in_auth_school(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.students
    where id = p_student_id
      and school_id = public.auth_school_id()
  );
$$;

drop policy if exists "Admins can manage parent_students in their school" on public.parent_students;
create policy "Admins can manage parent_students in their school"
  on public.parent_students for all
  to authenticated
  using (
    public.is_school_admin()
    and public.student_in_auth_school(parent_students.student_id)
  )
  with check (
    public.is_school_admin()
    and public.student_in_auth_school(parent_students.student_id)
  );

drop policy if exists "Admins can view school consents" on public.consents;
create policy "Admins can view school consents"
  on public.consents for select
  to authenticated
  using (
    public.is_school_admin()
    and public.student_in_auth_school(consents.student_id)
  );
