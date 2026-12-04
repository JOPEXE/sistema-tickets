# Sistema de tickets de soporte

Stack: React + Tailwind CSS · Node.js (Express) · PostgreSQL · Docker.

## Ejecutar con Docker
```bash
docker compose up --build
```
Abre http://localhost:8080 — cuentas de prueba: `usuario / 1234` y `admin / admin`
(se crean al primer arranque, con contraseñas encriptadas con bcrypt).
Para producción define `JWT_SECRET` y `POSTGRES_PASSWORD` en un archivo `.env`.

## Ejecutar sin Docker (desarrollo)
1. PostgreSQL local con una base `soporte`; carga `db/init.sql`.
2. `cd backend && npm install && DATABASE_URL=postgres://usuario:clave@localhost:5432/soporte npm run dev`
3. `cd frontend && npm install && npm run dev` → http://localhost:5173

## API
| Método | Ruta | Acceso | Requerimiento |
|---|---|---|---|
| POST | /api/auth/login | público | RF01 |
| GET | /api/catalog | sesión | RF02, RF03 |
| POST | /api/interactions/resolved | sesión | trazabilidad |
| POST | /api/tickets | sesión | RF04 |
| GET | /api/tickets | sesión (admin ve todos) | RF05 |
| PATCH | /api/tickets/:id | admin | RF05 |
| GET | /api/interactions | admin | trazabilidad |

## Despliegue (Render / Railway)
Crea un servicio PostgreSQL, ejecuta `db/init.sql` en él, y despliega `backend` y `frontend` como servicios Docker.
Backend: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN` (URL del frontend) y `DB_SSL=true` si el proveedor lo exige.
Frontend: construye con `VITE_API_URL` apuntando a la URL del backend (`.../api`).

## Estructura
`db/init.sql` esquema y catálogo · `backend/src` API · `frontend/src` interfaz (Chat, Panel, Log).
