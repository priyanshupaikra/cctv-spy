-- ==============================================================================
-- School Class Live View - Seed Data for Testing
-- ==============================================================================
-- Creates:
--   - 1 School: Sunshine Primary School
--   - 3 Classes: LKG (lkg), Class 2A (class-2a), Class 3B (class-3b)
--   - 5 Students
--   - 1 Admin user:   admin@test.local   / AdminPass123!
--   - 3 Test parents: parent1@test.local / TestPass123!
--                     parent2@test.local / TestPass123!
--                     parent3@test.local / TestPass123!
--   - app_settings.test_mode = true (TURN OFF BEFORE REAL USE!)
-- ==============================================================================

do $$
declare
  v_school_id uuid := '11111111-1111-1111-1111-111111111111';

  v_class_lkg uuid := '22222222-2222-2222-2222-222222222201';
  v_class_2a  uuid := '22222222-2222-2222-2222-222222222202';
  v_class_3b  uuid := '22222222-2222-2222-2222-222222222203';

  v_stu_1 uuid := '33333333-3333-3333-3333-333333333301';
  v_stu_2 uuid := '33333333-3333-3333-3333-333333333302';
  v_stu_3 uuid := '33333333-3333-3333-3333-333333333303';
  v_stu_4 uuid := '33333333-3333-3333-3333-333333333304';
  v_stu_5 uuid := '33333333-3333-3333-3333-333333333305';

  v_admin_uid   uuid := '44444444-4444-4444-4444-444444444400';
  v_parent1_uid uuid := '44444444-4444-4444-4444-444444444401';
  v_parent2_uid uuid := '44444444-4444-4444-4444-444444444402';
  v_parent3_uid uuid := '44444444-4444-4444-4444-444444444403';

  v_parent1_id uuid := '55555555-5555-5555-5555-555555555501';
  v_parent2_id uuid := '55555555-5555-5555-5555-555555555502';
  v_parent3_id uuid := '55555555-5555-5555-5555-555555555503';
begin
  -- 1. School
  insert into public.schools (id, name, timezone)
  values (v_school_id, 'Sunshine Primary School', 'Asia/Kolkata')
  on conflict (id) do nothing;

  -- 2. Classes
  -- NOTE: Change publish_password values in Admin Web before real use!
  insert into public.classes (id, school_id, name, stream_path, publish_username, publish_password, view_start, view_end)
  values
    (v_class_lkg, v_school_id, 'LKG',      'lkg',      'teacher_lkg', 'lkg_cam_pass_123', '08:30:00', '15:30:00'),
    (v_class_2a,  v_school_id, 'Class 2A', 'class-2a', 'teacher_2a',  '2a_cam_pass_123',  '08:30:00', '15:30:00'),
    (v_class_3b,  v_school_id, 'Class 3B', 'class-3b', 'teacher_3b',  '3b_cam_pass_123',  '08:30:00', '15:30:00')
  on conflict (id) do nothing;

  -- 3. Students (5 students)
  insert into public.students (id, school_id, class_id, name, roll_number)
  values
    (v_stu_1, v_school_id, v_class_lkg, 'Aarav Sharma',  'LKG-01'),
    (v_stu_2, v_school_id, v_class_2a,  'Diya Sharma',   '2A-04'),
    (v_stu_3, v_school_id, v_class_2a,  'Kabir Verma',   '2A-09'),
    (v_stu_4, v_school_id, v_class_3b,  'Ananya Nair',   '3B-02'),
    (v_stu_5, v_school_id, v_class_lkg, 'Rohan Nair',    'LKG-07')
  on conflict (id) do nothing;

  -- 4. Auth users (email + password for easy testing without SMS OTP)
  -- Admin user
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    v_admin_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    'admin@test.local', extensions.crypt('AdminPass123!', extensions.gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}', '{"full_name":"School Admin"}',
    now(), now(), '', '', '', ''
  ) on conflict (id) do nothing;

  insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  values (
    v_admin_uid, v_admin_uid,
    jsonb_build_object('sub', v_admin_uid::text, 'email', 'admin@test.local'),
    'email', v_admin_uid::text, now(), now(), now()
  ) on conflict do nothing;

  -- 3 Test Parents
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
  ) values
    (v_parent1_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'parent1@test.local', extensions.crypt('TestPass123!', extensions.gen_salt('bf')),
     now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Priya Sharma"}',
     now(), now(), '', '', '', ''),
    (v_parent2_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'parent2@test.local', extensions.crypt('TestPass123!', extensions.gen_salt('bf')),
     now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Rajesh Verma"}',
     now(), now(), '', '', '', ''),
    (v_parent3_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'parent3@test.local', extensions.crypt('TestPass123!', extensions.gen_salt('bf')),
     now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Meera Nair"}',
     now(), now(), '', '', '', '')
  on conflict (id) do nothing;

  insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  values
    (v_parent1_uid, v_parent1_uid, jsonb_build_object('sub', v_parent1_uid::text, 'email', 'parent1@test.local'), 'email', v_parent1_uid::text, now(), now(), now()),
    (v_parent2_uid, v_parent2_uid, jsonb_build_object('sub', v_parent2_uid::text, 'email', 'parent2@test.local'), 'email', v_parent2_uid::text, now(), now(), now()),
    (v_parent3_uid, v_parent3_uid, jsonb_build_object('sub', v_parent3_uid::text, 'email', 'parent3@test.local'), 'email', v_parent3_uid::text, now(), now(), now())
  on conflict do nothing;

  -- 5. Profiles
  insert into public.profiles (id, school_id, role, full_name)
  values
    (v_admin_uid,   v_school_id, 'admin',  'School Admin'),
    (v_parent1_uid, v_school_id, 'parent', 'Priya Sharma'),
    (v_parent2_uid, v_school_id, 'parent', 'Rajesh Verma'),
    (v_parent3_uid, v_school_id, 'parent', 'Meera Nair')
  on conflict (id) do nothing;

  -- 6. Parents
  insert into public.parents (id, school_id, user_id, phone, email, name)
  values
    (v_parent1_id, v_school_id, v_parent1_uid, '+919800000001', 'parent1@test.local', 'Priya Sharma'),
    (v_parent2_id, v_school_id, v_parent2_uid, '+919800000002', 'parent2@test.local', 'Rajesh Verma'),
    (v_parent3_id, v_school_id, v_parent3_uid, '+919800000003', 'parent3@test.local', 'Meera Nair')
  on conflict (id) do nothing;

  -- 7. Parent <-> Student links
  -- parent1 has Aarav (LKG) and Diya (Class 2A)
  -- parent2 has Kabir (Class 2A)
  -- parent3 has Ananya (Class 3B) and Rohan (LKG)
  insert into public.parent_students (parent_id, student_id)
  values
    (v_parent1_id, v_stu_1),
    (v_parent1_id, v_stu_2),
    (v_parent2_id, v_stu_3),
    (v_parent3_id, v_stu_4),
    (v_parent3_id, v_stu_5)
  on conflict (parent_id, student_id) do nothing;

  -- 8. App Settings
  -- IMPORTANT: test_mode is TRUE for initial testing.
  -- TURN THIS OFF (set enabled: false) BEFORE REAL USE!
  insert into public.app_settings (key, value, description)
  values (
    'test_mode',
    '{"enabled": true}'::jsonb,
    'When true, skips consent and viewing-hours checks and lets any logged-in parent view all classes. TURN OFF BEFORE REAL USE.'
  )
  on conflict (key) do nothing;
end $$;
