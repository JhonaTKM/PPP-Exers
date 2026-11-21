insert into public.users (username, email, password_hash, role, nombres, apellidos, telefono, cedula, ciudad,
                          especialidad, universidad, carrera, descripcion)
values
  ('profesor', 'profesor@exers.demo', '$2a$10$AXySq7Jx9ceaOJRId3ZI4uoWN.ITHC98pFBzzyxrgH1vSMbgLvdAe', 'Profesor',
   'Daniel David', 'Lorenzo Ramos', '999999999', '00000001', 'Quito',
   'Álgebra y Geometría', 'Universidad Nacional Mayor de San Marcos', '', ''),
  ('estudiante', 'estudiante@exers.demo', '$2a$10$AXySq7Jx9ceaOJRId3ZI4uoWN.ITHC98pFBzzyxrgH1vSMbgLvdAe', 'Estudiante',
   'Thais Catalina', 'Cabello Carrera', '988888888', '00000002', 'Quito',
   '', '', 'Ingeniería de Sistemas', 'Estudiante con alto interés en matemáticas.')
on conflict (username) do nothing;

insert into public.subjects (teacher_id, name, color, section, classroom, description, capacity)
select u.id, v.name, v.color, v.section, v.classroom, v.description, 30
from public.users u,
  (values
    ('GEOMETRIA',  '#fc3d39', 'A', 'A-201', 'Conceptos de geometría espacial, sólidos y proyecciones.'),
    ('ARITMETICA', '#ffd166', 'C', 'B-103', 'Operaciones fundamentales, divisibilidad y teoría de números.'),
    ('ALGEBRA',    '#7209b7', 'B', 'A-102', 'Variables, polinomios, factorización y funciones lineales.')
  ) as v(name, color, section, classroom, description)
where u.username = 'profesor'
  and not exists (select 1 from public.subjects s where s.teacher_id = u.id and s.name = v.name);

insert into public.enrollments (student_id, subject_id)
select st.id, s.id
from public.users st
join public.users te on te.username = 'profesor'
join public.subjects s on s.teacher_id = te.id and s.name = 'ALGEBRA'
where st.username = 'estudiante'
on conflict do nothing;

insert into public.exercises (subject_id, topic, question, options, correct_option)
select s.id, 'Funciones Lineales',
  'Determinar el dominio, rango y los puntos de intersección de la función lineal f(x) = -2x + 4.',
  '["Dom: R, Rango: R, Intersecciones: (0, 4) y (2, 0)",
    "Dom: R+, Rango: R+, Intersecciones: (0, 2) y (4, 0)",
    "Dom: [0, 4], Rango: [0, 2], Intersección: (2, 4)",
    "Dom: R, Rango: R, Pendiente m = +2, Intersección: (0, 0)"]'::jsonb,
  1
from public.subjects s
join public.users te on te.id = s.teacher_id and te.username = 'profesor'
where s.name = 'ALGEBRA'
  and not exists (select 1 from public.exercises e where e.subject_id = s.id and e.topic = 'Funciones Lineales');
