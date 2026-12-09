# Manual técnico

## 1. Arquitectura
Tres capas, cada una en su contenedor:

| Capa | Servicio | Tecnología | Función |
|---|---|---|---|
| Presentación | `frontend` | React + Vite + Tailwind, servido por nginx | Pantallas por rol. nginx redirige `/api/` al backend y devuelve `index.html` para las rutas de la SPA. |
| Lógica | `backend` | Node 20 + Express | API REST bajo `/api`, autenticación, control de rol, reglas del flujo de estados y manejo de adjuntos. |
| Datos | `db` | PostgreSQL 16 | Guarda usuarios, catálogo, tickets, historial, mensajes, adjuntos, interacciones y valoraciones. |

```
Navegador ──:8080──> frontend (nginx) ──/api/──> backend (Express :3000) ──> db (PostgreSQL :5432)
```

- Red interna: `docker compose` crea una red por defecto y los servicios se hablan por nombre (`db`, `backend`).
- Solo se publica el puerto `8080` del frontend. El backend y la base de datos no se exponen al exterior.
- Volúmenes:
  - `pgdata`: datos de PostgreSQL (`/var/lib/postgresql/data`).
  - `uploads`: archivos adjuntos (`/app/uploads` en el backend).
- `db/init.sql` se carga solo la primera vez que se crea el volumen `pgdata`. Las cuentas de prueba las crea el backend al arrancar si la tabla `users` está vacía.
- El `db` tiene healthcheck y el backend espera a que esté sano antes de iniciar.

## 2. Variables de entorno
Se definen en `.env` (copia de `.env.example`, no se sube al repositorio). `docker-compose.yml` las pasa a los contenedores.

| Variable | Dónde se usa | Descripción |
|---|---|---|
| `POSTGRES_PASSWORD` | `db` y `backend` | Contraseña del usuario `soporte` de PostgreSQL. Si falta, usa `soporte123`. |
| `JWT_SECRET` | `backend` | Clave para firmar los tokens. Si falta, usa un valor por defecto, así que hay que cambiarla. |

El compose fija además `DATABASE_URL` y `PORT=3000` para el backend. El backend también acepta `CORS_ORIGIN` (lista separada por comas), `UPLOAD_DIR` y `DB_SSL`, pero el compose no las define.

## 3. Base de datos
Esquema en `db/init.sql`. Nombres de tablas y columnas en inglés.

| Tabla | Propósito |
|---|---|
| `departments` | Los 5 departamentos (Finanzas, Recursos Humanos, Marketing, Mantenimiento y TI). |
| `users` | Cuentas con correo, hash bcrypt, rol (solicitante, agente o administrador), departamento y si está activa. |
| `topics` | Temas del asistente: categoría, tipo de respuesta (texto, guía o pdf), PDF asociado y si es crítico. |
| `guide_steps` | Pasos ordenados de los temas de tipo guía. |
| `tickets` | Tickets con solicitante, agente, área, tema, tipo, prioridad, estado, solución y fechas. El código `TCK-0001` lo genera un trigger a partir del id. |
| `ticket_history` | Historial de cada cambio de estado y de asignación, con fecha, hora y responsable. |
| `ticket_messages` | Mensajes entre solicitante y agente dentro del ticket. |
| `ticket_attachments` | Datos de cada adjunto (nombre original, nombre guardado, tipo y tamaño). El archivo está en el volumen `uploads`. |
| `interactions` | Cada consulta terminada del asistente, `resuelta` o `derivada`. Alimenta el % de autogestión. |
| `feedback` | Valoración del asistente y de la atención (1 a 5) y comentario. Una por ticket. |

Las restricciones `CHECK` limitan los valores de rol, estado, prioridad, tipo de solicitud y tipo de respuesta.

## 4. Seguridad
- **Contraseñas**: se guardan con hash `bcryptjs`, nunca en texto plano.
- **Sesión**: login con JWT que expira a las 8 horas. El token lleva el id y el rol del usuario. Una cuenta desactivada no puede iniciar sesión.
- **Roles en el backend**: el middleware `requireRole` se aplica en cada ruta sensible (por ejemplo `/api/metrics` y `/api/agents` exigen administrador). Ocultar botones en el frontend es solo comodidad.
- **Acceso al ticket**: el detalle, los mensajes y los adjuntos solo los ve el solicitante dueño, el agente asignado o el administrador. Las acciones de estado las valida `services/ticketState.js`, que revisa que el usuario sea el responsable y que el cambio esté permitido (si no, responde 403 o 409).
- **Adjuntos**:
  - Máximo 5 MB y un archivo por envío.
  - Solo png, jpg y pdf: se revisa la extensión, el tipo MIME y además los primeros bytes del archivo (firma), así un archivo renombrado se rechaza.
  - Se guardan con un nombre aleatorio (UUID) en el volumen `uploads`.
  - No se sirven como archivos estáticos: la descarga pasa por Express (`/api/attachments/:id/download`), que verifica que el usuario participe del ticket.
  - Se eliminan con `DELETE /api/tickets/:id/attachments/:attId`: solo quien subió el archivo, mientras el ticket no esté Cerrado ni Cancelado. Se borra la fila y el archivo del volumen.
- **PDF de los temas**: se sirven por `/api/resources/:file` solo con sesión iniciada y solo si el archivo existe en `backend/resources`.
- **Transacciones**: crear el ticket, su primer registro de historial y la interacción que lo originó se guardan en una sola transacción (BEGIN/COMMIT/ROLLBACK). Los cambios de estado y la asignación también usan transacción con bloqueo de la fila (`FOR UPDATE`).
- **Idempotencia**: el formulario envía una cabecera `Idempotency-Key`. Si el envío se repite (doble clic o reintento), el backend devuelve el ticket ya creado en lugar de duplicarlo.
- **Otros**: consultas SQL con parámetros, tamaño máximo del cuerpo JSON de 10 KB, secretos en `.env` fuera del repositorio.

## 5. Operación
Ejecutar los comandos en la carpeta del proyecto.

- Levantar: `docker compose up -d --build`
- Estado: `docker compose ps`
- Logs: `docker compose logs -f backend` (también `db` y `frontend`)
- Detener: `docker compose down` (conserva los datos)
- Reiniciar datos: `docker compose down -v` (borra base de datos y adjuntos)

### Respaldo
Base de datos (en PowerShell se usa `cmd /c` para que el archivo no quede con codificación UTF-16):
```powershell
cmd /c "docker compose exec -T db pg_dump -U soporte soporte > respaldo.sql"
```
Adjuntos: están en el volumen `uploads`. Para copiarlos a la carpeta actual:
```powershell
docker compose cp backend:/app/uploads ./respaldo-uploads
```

### Restaurar
Con los servicios arriba y la base vacía (por ejemplo después de `docker compose down -v` y `docker compose up -d --build`):
```powershell
cmd /c "docker compose exec -T db psql -U soporte -d soporte < respaldo.sql"
```
Si el respaldo choca con los datos iniciales, hay que restaurar sobre una base creada sin `init.sql` o borrar las tablas antes. Los adjuntos se copian de vuelta con `docker compose cp ./respaldo-uploads/. backend:/app/uploads`.

## 6. Pruebas realizadas
El equipo hizo estas pruebas durante el desarrollo de cada etapa:
- **API con curl**: login válido e inválido, acceso con distintos roles a rutas protegidas (403 esperado), creación de tickets con y sin `Idempotency-Key`, transiciones de estado permitidas y no permitidas, resolver sin solución, subida de adjuntos válidos e inválidos (formato, tamaño y firma), descarga por usuarios sin permiso, valoración repetida e indicadores.
- **Navegador (QA manual)** de los 7 flujos principales: inicio de sesión por rol, asistente con respuesta resuelta, derivación y creación de ticket, asignación por el administrador, atención del agente hasta Resuelto, confirmación y valoración del solicitante, e indicadores. También se revisó la vista en celular.
- **Pruebas automatizadas (Jest + Supertest)**: 161 pruebas en `backend/tests/` (33 unitarias del flujo de estados y 128 de integración de la API contra una base PostgreSQL de prueba), todas aprobadas. Cómo ejecutarlas y resultados en [pruebas-automatizadas.md](pruebas-automatizadas.md).

El detalle de los casos manuales está en [plan-de-pruebas.md](plan-de-pruebas.md).

## 7. Limitaciones conocidas y mejoras futuras
Limitaciones del MVP (lo que `CLAUDE.md` deja fuera de alcance):
- No hay pantallas para administrar usuarios, departamentos, temas ni guías. Se cambian en `db/init.sql` o en la base de datos.
- No hay clientes externos ni contraseñas temporales.
- El solicitante no puede rechazar una solución.
- No hay notificaciones.
- No hay formularios configurables.
- No hay auditoría ampliada: solo el historial de estados y asignaciones.
- La asignación de agentes es manual.

Otras limitaciones: el sitio se sirve por HTTP en `localhost` (para producción haría falta HTTPS), y el frontend no tiene pruebas automatizadas (se prueba a mano).

Mejoras futuras: administración de usuarios y catálogo, notificaciones por correo, asignación automática según departamento, rechazo de solución con reapertura, más reportes, pruebas automatizadas del frontend y ejecución automática de las pruebas en cada pull request.
