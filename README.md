# SistemaDeSoporte – MVP

Sistema web de autogestión y tickets de soporte para trabajadores internos de una PYME. El trabajador consulta primero un asistente con respuestas, guías y PDF. Si no le sirve, el asistente lo deriva y se crea un ticket que un agente atiende hasta cerrarlo. El administrador asigna los tickets y revisa indicadores.

Proyecto de especialidad AIEP (Joaquín Nahuelpi y Joaquín Peña). Demostración: 16 de diciembre de 2026. El alcance completo está en `CLAUDE.md`.

## Funciones
- **Solicitante:** asistente de autogestión por departamento (texto, guía paso a paso o PDF); si no resuelve la duda, lo deriva y crea un ticket. Puede seguir sus tickets, escribir mensajes, adjuntar archivos, confirmar la solución y valorar la atención.
- **Agente:** ve solo los tickets que le asignaron, los avanza (Abierto → En proceso → Resuelto) y escribe la solución.
- **Administrador:** ve todos los tickets por prioridad (Crítica, Alta, Media y Baja), asigna agentes y revisa indicadores por departamento (autogestión, tickets por estado, tiempo de resolución y valoración).

## Stack
- Frontend: React + Vite + Tailwind CSS + React Router (servido con nginx).
- Backend: Node.js + Express (API REST bajo `/api`), `pg`, `bcryptjs`, `jsonwebtoken`, `multer`, `dotenv`.
- Base de datos: PostgreSQL 16 (`db/init.sql`).
- Docker Compose con tres servicios: `db`, `backend` y `frontend`.

## Requisitos
- Windows con Docker Desktop instalado y abierto (que diga "running").
- Git.
- Puerto 8080 libre.

## Instalación (Windows PowerShell)
1. Clonar el repositorio y entrar a la carpeta:
   ```powershell
   git clone <url-del-repositorio> SistemaDeSoporte
   cd SistemaDeSoporte
   ```
2. Copiar el archivo de variables:
   ```powershell
   Copy-Item .env.example .env
   ```
   Abre `.env` y cambia `POSTGRES_PASSWORD` y `JWT_SECRET`.
3. Construir y levantar todo:
   ```powershell
   docker compose up -d --build
   ```
4. Abrir http://localhost:8080 en el navegador e iniciar sesión con una cuenta de prueba.

La primera vez demora unos minutos porque construye las imágenes. Para ver si todo quedó arriba: `docker compose ps`.

Si no defines `JWT_SECRET` en `.env`, el backend genera una clave aleatoria en cada arranque: es segura, pero al reiniciar el backend se cierran las sesiones. Define `JWT_SECRET` y `POSTGRES_PASSWORD` para uso real.

## Cuentas de prueba
Todas usan la contraseña `Demo1234`.

| Correo | Nombre | Rol | Departamento |
|---|---|---|---|
| admin@demo.cl | Administrador del Sistema | administrador | TI |
| agente1@demo.cl | Carlos Muñoz | agente | TI |
| agente2@demo.cl | Camila Fuentes | agente | Finanzas |
| maria@demo.cl | María Soto | solicitante | Finanzas |
| pedro@demo.cl | Pedro Rojas | solicitante | TI |
| ana@demo.cl | Ana Pérez | solicitante | Recursos Humanos |

## Pruebas
El backend tiene pruebas automatizadas (Jest + Supertest) en `backend/tests/`. Las unitarias corren sin base de datos:
```bash
cd backend
npm install
npm test
```
Para correr también las de integración hace falta una base PostgreSQL desechable y la variable `TEST_DATABASE_URL` (sin ella se omiten). Detalles y resultados en [docs/pruebas-automatizadas.md](docs/pruebas-automatizadas.md).

## Reiniciar los datos
Para borrar la base de datos y los adjuntos y volver al estado inicial:
```powershell
docker compose down -v
docker compose up -d --build
```
Para apagar sin borrar datos: `docker compose down`.

Si el login queda bloqueado por demasiados intentos fallidos, espera 15 minutos o ejecuta `docker compose restart backend`.

## Estructura de carpetas
```
SistemaDeSoporte/
├── CLAUDE.md               alcance y reglas del proyecto
├── docker-compose.yml      servicios db, backend y frontend
├── .env.example            variables de entorno de ejemplo
├── db/init.sql             esquema y datos iniciales
├── backend/
│   ├── resources/          PDF de ejemplo de los temas
│   └── src/
│       ├── index.js        arranque y montaje de rutas
│       ├── db.js           conexión y creación de cuentas de prueba
│       ├── middleware/     autenticación y control de rol
│       ├── routes/         rutas de la API
│       └── services/       reglas del flujo de estados
├── frontend/
│   ├── nginx.conf          sirve la app y redirige /api al backend
│   └── src/
│       ├── pages/          pantallas
│       └── components/     menú lateral y componentes comunes
└── docs/                   manual de usuario, manual técnico, plan de pruebas y pruebas automatizadas
```

## API
Todas las rutas van bajo `/api` y, salvo las públicas, exigen el token JWT en `Authorization: Bearer ...`. El rol se verifica en el backend.

| Método | Ruta | Rol | RF |
|---|---|---|---|
| GET | `/api/health` | público | – |
| POST | `/api/auth/login` | público | RF01 |
| GET | `/api/auth/me` | cualquier sesión | RF01, RF02 |
| GET | `/api/catalog` | cualquier sesión | RF03 |
| GET | `/api/resources/:file` | cualquier sesión | RF05 |
| POST | `/api/interactions/resolved` | solicitante | RF05 |
| GET | `/api/tickets/duplicates?topicId=` | solicitante | RF08 |
| POST | `/api/tickets` | solicitante | RF06, RF07 |
| GET | `/api/tickets/mine` | solicitante | RF09 |
| GET | `/api/tickets` | administrador | RF10 |
| GET | `/api/agents` | administrador | RF10 |
| PATCH | `/api/tickets/:id/assign` | administrador | RF10 |
| GET | `/api/tickets/assigned` | agente | RF11 |
| GET | `/api/tickets/:id` | solicitante dueño, agente asignado o administrador | RF09, RF15 |
| POST | `/api/tickets/:id/start` | agente asignado | RF11, RF15 |
| POST | `/api/tickets/:id/resolve` | agente asignado | RF11, RF15 |
| POST | `/api/tickets/:id/confirm` | solicitante dueño | RF14, RF15 |
| POST | `/api/tickets/:id/cancel` | solicitante dueño | RF14, RF15 |
| GET | `/api/tickets/:id/messages` | solicitante dueño, agente asignado o administrador | RF12 |
| POST | `/api/tickets/:id/messages` | solicitante dueño o agente asignado | RF12 |
| GET | `/api/tickets/:id/attachments` | solicitante dueño, agente asignado o administrador | RF13 |
| POST | `/api/tickets/:id/attachments` | solicitante dueño o agente asignado | RF13 |
| DELETE | `/api/tickets/:id/attachments/:attId` | quien subió el archivo (solicitante dueño o agente asignado) | RF13 |
| GET | `/api/attachments/:id/download` | solicitante dueño, agente asignado o administrador | RF13 |
| POST | `/api/tickets/:id/feedback` | solicitante dueño | RF16 |
| GET | `/api/metrics` | administrador | RF17 |

## Requerimientos cubiertos
- [x] RF01 Iniciar sesión con correo y contraseña (bcryptjs + JWT)
- [x] RF02 Menú según el rol, con permisos verificados en el backend
- [x] RF03 Asistente con los 5 departamentos, categorías y temas
- [x] RF04 Botones Volver, Inicio y Cancelar en el asistente
- [x] RF05 Respuesta, guía o PDF y pregunta «¿Se resolvió tu consulta?»
- [x] RF06 Derivación a atención humana (respuesta No, «Mi problema no aparece» o tema crítico)
- [x] RF07 Creación del ticket con código TCK-0001
- [x] RF08 Aviso de posible duplicado
- [x] RF09 Mis tickets del solicitante
- [x] RF10 Listado del administrador y asignación manual de agente
- [x] RF11 Mis tickets del agente y avance según el flujo
- [x] RF12 Mensajes dentro del ticket
- [x] RF13 Adjuntos png, jpg o pdf de hasta 5 MB, que quien los subió puede eliminar
- [x] RF14 Confirmar la solución o cancelar el ticket
- [x] RF15 Historial de cambios de estado
- [x] RF16 Valoración opcional de 1 a 5
- [x] RF17 Indicadores por departamento

## Flujo de estados
```
Abierto ──> En proceso ──> Resuelto ──> Cerrado
   └──> Cancelado
```
- Abierto a En proceso y En proceso a Resuelto: lo hace el agente asignado. Para pasar a Resuelto debe escribir la solución.
- Resuelto a Cerrado: lo confirma el solicitante.
- Abierto a Cancelado: lo hace el solicitante.
- No se permite ningún otro cambio. Cada cambio queda en el historial con fecha, hora y responsable.

## Seguridad
Medidas aplicadas:
- Contraseñas con bcrypt y sesión con JWT (HS256, 8 horas). Sin `JWT_SECRET` se usa una clave aleatoria en cada arranque.
- Permisos por rol verificados siempre en el backend, y comprobación de que el ticket o el adjunto pertenece al usuario.
- Límite de 8 intentos fallidos de login por IP cada 15 minutos (error 429). El login tarda lo mismo exista o no el correo.
- Consultas SQL parametrizadas y entradas validadas con tamaño máximo.
- Adjuntos validados por extensión, tipo MIME y contenido real del archivo (png, jpg o pdf, hasta 5 MB), guardados con nombre aleatorio y entregados solo a quienes participan en el ticket.
- nginx con cabeceras de seguridad (CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`), sin mostrar su versión y sin CORS abierto.
- Backend en Docker sin root, sin capacidades extra y con `no-new-privileges`. La base de datos no se expone fuera de Docker.
- Los secretos van en `.env`, que no se sube al repositorio.

Limitaciones conocidas, porque es un proyecto de demostración:
- Las cuentas de prueba y la contraseña de Postgres por defecto (`soporte123`) son datos de demostración.
- El token de sesión se guarda en `localStorage`; la CSP y la ausencia de HTML inyectado reducen el riesgo de XSS.
- No hay pantalla para desactivar usuarios, así que el estado de la cuenta se revisa solo al iniciar sesión.

## Documentación
- [Manual de usuario](docs/manual-usuario.md)
- [Manual técnico](docs/manual-tecnico.md)
- [Plan de pruebas](docs/plan-de-pruebas.md)
- [Pruebas automatizadas](docs/pruebas-automatizadas.md)

## Pull requests del proyecto
| Etapa | Rama | Contenido |
|---|---|---|
| 1 | `feat/base-datos-auth` | Esquema de base de datos, login, roles y Docker (RF01, RF02) |
| 2 | `feat/asistente-tickets` | Asistente de autogestión, derivación y creación de tickets (RF03–RF09) |
| 3 | `feat/atencion-indicadores` | Asignación, flujo de estados, mensajes, adjuntos, valoración e indicadores (RF10–RF17) |
| 4 | `docs/manual` | Documentación: README, manuales y plan de pruebas |
| 5 | `fix/endurecimiento-seguridad` | Límite de intentos de login, JWT fijo, CORS cerrado, cabeceras de seguridad y backend sin root en Docker |
| 6 | `chore/react-router-7` | Actualización de react-router-dom a la versión 7 |
| 7 | `docs/portafolio` | Licencia MIT, presentación del proyecto y medidas de seguridad en el README |
| 8 | `docs/demo` | Datos de demostración y guion de la demostración |
| 9 | `test/jest` | Pruebas automatizadas con Jest y Supertest |

## Pendientes conocidos
`npm audit` del frontend marca 2 vulnerabilidades: una alta en `vite` y una moderada en `esbuild`. Todas afectan al servidor de desarrollo, que no se usa en Docker (`vite` solo compila y la imagen final es nginx con archivos estáticos). Corregirlas exige pasar `vite` de la 5 a la 8, un salto mayor que no se justifica para este proyecto.

## Licencia
MIT. Ver [LICENSE](LICENSE).
