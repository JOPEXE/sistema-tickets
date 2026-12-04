# SistemaDeSoporte – MVP

Sistema web de autogestión y tickets de soporte (React + Tailwind · Node/Express · PostgreSQL · Docker). Especificación completa en `CLAUDE.md`.

## Ejecutar con Docker
```bash
cp .env.example .env     # cambia POSTGRES_PASSWORD y JWT_SECRET
docker compose up -d --build
```
Abre http://localhost:8080. Solo se publica el frontend; `/api` se redirige al backend y la base de datos no se expone.
Para reiniciar los datos: `docker compose down -v`.

Si no defines `JWT_SECRET` en `.env`, el backend genera una clave aleatoria en cada arranque: es segura, pero al reiniciar el backend se cierran las sesiones. Define `JWT_SECRET` y `POSTGRES_PASSWORD` para uso real.

## Cuentas de prueba (contraseña `Demo1234`)
| Correo | Rol | Departamento |
|---|---|---|
| admin@demo.cl | administrador | TI |
| agente1@demo.cl | agente | TI |
| agente2@demo.cl | agente | Finanzas |
| maria@demo.cl | solicitante | Finanzas |
| pedro@demo.cl | solicitante | TI |
| ana@demo.cl | solicitante | Recursos Humanos |

## Estado de las etapas
- [x] Etapa 1 `feat/base-datos-auth`: esquema completo, login y roles (RF01, RF02), historial en BD (base de RF15).
- [x] Etapa 2 `feat/asistente-tickets`: asistente y creación de tickets.
- [x] Etapa 3 `feat/atencion-indicadores`: asignación, atención por estados, mensajes, adjuntos, valoración e indicadores (RF10–RF17).
- [ ] Etapa 4 `docs/manual`: manual de uso.

## Desarrollo sin Docker
1. PostgreSQL con una base `soporte`; carga `db/init.sql`.
2. `cd backend && npm ci && DATABASE_URL=postgres://usuario:clave@localhost:5432/soporte npm run dev`
3. `cd frontend && npm ci && npm run dev` → http://localhost:5173
