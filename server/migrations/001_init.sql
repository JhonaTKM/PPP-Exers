create extension if not exists pgcrypto;

create table if not exists public.users (
  id            uuid primary key default gen_random_uuid(),
  username      text not null unique,
  email         text not null unique,
  password_hash text not null,
  role          text not null check (role in ('Estudiante', 'Profesor')),
  nombres       text not null,
  apellidos     text not null,
  telefono      text not null default '',
  cedula        text not null default '',
  ciudad        text not null default '',
  especialidad  text not null default '',
  universidad   text not null default '',
  carrera       text not null default '',
  descripcion   text not null default '',
  created_at    timestamptz not null default now()
);

create table if not exists public.subjects (
  id          bigint generated always as identity primary key,
  teacher_id  uuid not null references public.users(id) on delete cascade,
  name        text not null,
  color       text not null default '#7209b7',
  section     text not null default '',
  classroom   text not null default '',
  description text not null default '',
  capacity    int  not null default 30 check (capacity > 0),
  created_at  timestamptz not null default now()
);
create index if not exists subjects_teacher_idx on public.subjects(teacher_id);

create table if not exists public.enrollments (
  student_id  uuid   not null references public.users(id) on delete cascade,
  subject_id  bigint not null references public.subjects(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (student_id, subject_id)
);
create index if not exists enrollments_subject_idx on public.enrollments(subject_id);

create table if not exists public.exercises (
  id             bigint generated always as identity primary key,
  subject_id     bigint not null references public.subjects(id) on delete cascade,
  topic          text   not null,
  question       text   not null,
  options        jsonb  not null check (jsonb_typeof(options) = 'array'),
  correct_option int    not null check (correct_option between 1 and 4),
  created_at     timestamptz not null default now()
);
create index if not exists exercises_subject_idx on public.exercises(subject_id);

create table if not exists public.submissions (
  id              bigint generated always as identity primary key,
  exercise_id     bigint not null references public.exercises(id) on delete cascade,
  student_id      uuid   not null references public.users(id) on delete cascade,
  selected_option int    not null check (selected_option between 1 and 4),
  is_correct      boolean not null,
  file_path       text   not null default '',
  score           numeric(4,1) check (score between 0 and 20),
  feedback        text   not null default '',
  graded_at       timestamptz,
  created_at      timestamptz not null default now(),
  unique (exercise_id, student_id)
);
create index if not exists submissions_student_idx on public.submissions(student_id);

create table if not exists public.consultations (
  id          bigint generated always as identity primary key,
  student_id  uuid   not null references public.users(id) on delete cascade,
  teacher_id  uuid   not null references public.users(id) on delete cascade,
  subject_id  bigint not null references public.subjects(id) on delete cascade,
  topic       text   not null,
  created_at  timestamptz not null default now()
);
create index if not exists consultations_student_idx on public.consultations(student_id);
create index if not exists consultations_teacher_idx on public.consultations(teacher_id);

create table if not exists public.messages (
  id               bigint generated always as identity primary key,
  consultation_id  bigint not null references public.consultations(id) on delete cascade,
  sender_id        uuid   not null references public.users(id) on delete cascade,
  body             text   not null,
  created_at       timestamptz not null default now()
);
create index if not exists messages_consultation_idx on public.messages(consultation_id, created_at);

alter table public.users         enable row level security;
alter table public.subjects      enable row level security;
alter table public.enrollments   enable row level security;
alter table public.exercises     enable row level security;
alter table public.submissions   enable row level security;
alter table public.consultations enable row level security;
alter table public.messages      enable row level security;
