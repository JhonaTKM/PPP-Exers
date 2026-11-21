# Exers API (Go + gorilla/mux + Supabase)

Backend REST de la app Exers. Usa:

- **Go** con **gorilla/mux** (rutas) y **gorilla/handlers** (CORS y logs)
- **Supabase Postgres** como base de datos (driver `pgx`)
- **Supabase Storage** para los archivos de solución que suben los alumnos
- Autenticación propia: contraseñas con **bcrypt** y sesiones con **JWT**

```
server/
├── cmd/api/main.go          # punto de entrada
├── internal/api/            # rutas y handlers (auth, materias, ejercicios, consultas...)
├── internal/config/         # variables de entorno
├── internal/storage/        # cliente de Supabase Storage
├── migrations/
│   ├── 001_init.sql         # tablas (obligatorio)
│   └── 002_seed_demo.sql    # datos de prueba (opcional)
├── .env.example
└── Dockerfile
```

---

## Paso a paso: conectar con Supabase

### 1. Crear el proyecto
1. Entra a <https://supabase.com>, inicia sesión y pulsa **New project**.
2. Elige un nombre (p. ej. `exers`) y una **Database Password**. **Guárdala**: la necesitarás en el paso 3.
3. Región: la más cercana (p. ej. *South America (São Paulo)*). Espera a que termine de crearse (~2 min).

### 2. Crear las tablas
1. En el menú izquierdo abre **SQL Editor** → **New query**.
2. Copia todo el contenido de [`migrations/001_init.sql`](migrations/001_init.sql), pégalo y pulsa **Run**.
   Debe decir *Success. No rows returned*.
3. (Opcional) Repite con [`migrations/002_seed_demo.sql`](migrations/002_seed_demo.sql) para crear datos de prueba:
   - usuario `profesor` / contraseña `123456`
   - usuario `estudiante` / contraseña `123456`
4. Comprueba en **Table Editor** que aparecen las tablas `users`, `subjects`, `enrollments`, `exercises`, `submissions`, `consultations` y `messages`.

> El script activa **Row Level Security** sin políticas. Así nadie puede leer las tablas con la API pública de Supabase (la *anon key*). Solo el backend Go tiene acceso, porque se conecta directamente a Postgres.

### 3. Obtener la cadena de conexión (`DATABASE_URL`)
1. Pulsa el botón **Connect** (arriba, en el panel del proyecto).
2. En la pestaña **Connection String** elige el modo **Session pooler**. Funciona en redes IPv4, que son la mayoría de redes domésticas y universitarias. La opción *Direct connection* solo funciona con IPv6.
3. Copia la URI. Se ve así:
   ```
   postgresql://postgres.abcdefghijkl:[YOUR-PASSWORD]@aws-0-sa-east-1.pooler.supabase.com:5432/postgres
   ```
4. Reemplaza `[YOUR-PASSWORD]` por la contraseña del paso 1. Si la contraseña tiene caracteres especiales (`@`, `#`, `/`, `?`…), codifícalos para URL (por ejemplo, `@` se escribe `%40`).

### 4. Crear el bucket para las soluciones (Storage)
1. Menú izquierdo → **Storage** → **New bucket**.
2. Nombre: `soluciones`. **Deja desactivado "Public bucket"**: los archivos son privados y el backend genera enlaces temporales para el profesor.
3. Opcional: en *Restrict file upload size* pon `10 MB` y en *Allowed MIME types* `image/*, application/pdf`.

### 5. Obtener la URL y la service_role key
1. Abre **Project Settings** → **API** (o **API Keys**).
2. Copia la **Project URL** (`https://abcdefghijkl.supabase.co`). Va en `SUPABASE_URL`.
3. Copia la clave **`service_role`**. Va en `SUPABASE_SERVICE_ROLE_KEY`. Si tu panel muestra las claves nuevas (`sb_publishable_…` / `sb_secret_…`), abre la pestaña **Legacy API Keys** y copia la `service_role` de ahí: es la que este backend envía como `Bearer`.
   ⚠️ Esta clave salta todas las restricciones de seguridad. **Solo va en el servidor**: nunca en la app ni en GitHub.

### 6. Configurar el backend
```bash
cd server
cp .env.example .env
openssl rand -hex 32        # copia el resultado en JWT_SECRET
```
Edita `server/.env`:
```env
PORT=8080
DATABASE_URL=postgresql://postgres.abcdefghijkl:TU_PASSWORD@aws-0-sa-east-1.pooler.supabase.com:5432/postgres
JWT_SECRET=<resultado de openssl>
SUPABASE_URL=https://abcdefghijkl.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service_role key>
STORAGE_BUCKET=soluciones
```
`server/.env` ya está en `.gitignore`.

### 7. Ejecutar el backend
Requisito: Go 1.26 o superior (`brew install go`).
```bash
cd server
go run ./cmd/api
# Exers API escuchando en http://0.0.0.0:8080 (storage: true)
```
Comprueba que funciona:
```bash
curl http://localhost:8080/api/health
# {"db":true,"ok":true,"storage":true}

curl -X POST http://localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"profesor","password":"123456"}'
```

### 8. Conectar la app (Expo)
En otra terminal, desde la raíz del proyecto:
```bash
npm install
npx expo start
```
- **Celular con Expo Go**: debe estar en la **misma red Wi-Fi** que la computadora. La app usa sola la IP de tu PC (`http://<IP>:8080/api`), así que no tienes que configurar nada.
- **Emulador Android / simulador iOS / web**: funcionan sin configuración.
- Si quieres fijar otra URL (por ejemplo, el backend desplegado), crea un `.env` en la raíz:
  ```env
  EXPO_PUBLIC_API_URL=https://tu-api.onrender.com/api
  ```
  Después reinicia Expo con `npx expo start -c`.

Si el celular no conecta: revisa que el firewall de macOS permita conexiones entrantes a `exers-api` o `go`, y que la red no aísle a los dispositivos entre sí (algunas redes universitarias lo hacen). En ese caso usa el backend desplegado.

### 9. (Opcional) Desplegar el backend
El `Dockerfile` sirve para Render, Railway o Fly.io. Ejemplo con **Render**:
1. **New → Web Service** → conecta el repositorio de GitHub.
2. *Root Directory*: `server`, *Runtime*: **Docker**.
3. En **Environment** agrega las mismas variables de `server/.env`. `PORT` lo asigna Render solo.
4. Al terminar, usa la URL pública en `EXPO_PUBLIC_API_URL` (por ejemplo `https://exers-api.onrender.com/api`).

---

## Endpoints

Todas las rutas empiezan con `/api`. Excepto `health`, `auth/register` y `auth/login`, todas requieren el encabezado `Authorization: Bearer <token>`.

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/health` | — | Estado de la base de datos y del storage |
| POST | `/auth/register` | — | Registro; devuelve `{ token, user }` |
| POST | `/auth/login` | — | Inicio de sesión con usuario **o** correo |
| GET / PUT / DELETE | `/me` | ambos | Ver, editar o eliminar el perfil |
| PUT | `/me/password` | ambos | Cambiar contraseña (`currentPassword`, `newPassword`) |
| GET | `/subjects` | ambos | Profesor: sus materias · Estudiante: materias inscritas |
| POST | `/subjects` | Profesor | Crear materia |
| GET | `/subjects/available` | Estudiante | Materias a las que aún no se unió |
| POST | `/subjects/{id}/enroll` | Estudiante | Unirse (valida vacantes y que no repita la materia) |
| GET | `/subjects/{id}/topics` | Profesor | Temas (agrupados desde los ejercicios) |
| GET | `/subjects/{id}/topic-students?topic=` | Profesor | Avance de los alumnos en un tema |
| GET | `/subjects/{id}/exercises` | Profesor | Ejercicios con conteo de entregas |
| POST | `/exercises` | Profesor | Crear ejercicio (4 opciones + la correcta) |
| GET | `/exercises/pending` | Estudiante | Ejercicios pendientes (sin la respuesta correcta) |
| POST | `/exercises/{id}/submissions` | Estudiante | Enviar respuesta (`selectedOption`, `filePath`) |
| GET | `/exercises/{id}/submissions` | Profesor | Entregas de un ejercicio |
| GET | `/submissions/{id}` | ambos | Detalle de una entrega, con enlace temporal al archivo |
| PUT | `/submissions/{id}/grade` | Profesor | Calificar (0–20) con observación |
| GET | `/grades?subjectId=` | Estudiante | Mis notas en una materia |
| POST | `/uploads` | ambos | Subir imagen o PDF (multipart, campo `file`, máx. 10 MB) |
| GET / POST | `/consultations` | ambos / Estudiante | Listar / crear consulta |
| GET | `/consultations/{id}` | participantes | Datos de la consulta y mensajes |
| POST | `/consultations/{id}/messages` | participantes | Enviar mensaje |

Los errores siempre responden JSON: `{"error": "mensaje en español"}`.
