# SistemaDeSoporte – MVP

Proyecto de especialidad AIEP (Joaquín Nahuelpi y Joaquín Peña). Sistema web de autogestión y tickets de soporte para trabajadores internos de una PYME. Demostración: 16 de diciembre de 2026.

## Punto de partida
Se parte del prototipo existente (Chat, Panel, Log; login por usuario; 4 departamentos). Se reutiliza lo que sirve y se adapta a este documento.

## Stack
- `frontend/`: React + Vite + Tailwind CSS + React Router.
- `backend/`: Node.js + Express (API REST bajo `/api`), `pg`, `bcryptjs`, `jsonwebtoken`, `multer`, `dotenv`.
- `db/init.sql`: esquema y datos de prueba (PostgreSQL 16).
- `docker-compose.yml`: servicios `db`, `backend` y `frontend`, con volumen para la base de datos y otro para los adjuntos (`uploads`). Solo se publica el puerto del frontend, que redirige `/api` al backend. La base de datos no se expone.
- Todo debe levantar con `docker compose up -d --build`.

## Reglas de trabajo
- Mantenerlo simple: implementar solo los requerimientos RF01–RF17 de abajo. No agregar funciones extra, librerías innecesarias ni pantallas que no estén en el menú.
- La interfaz va en español. El código, las tablas y las columnas, en inglés.
- Los permisos se verifican siempre en el backend con un middleware de rol, no solo ocultando botones.
- La creación del ticket, su primer registro de historial y la interacción que lo originó se guardan en una sola transacción (BEGIN/COMMIT/ROLLBACK).
- Los adjuntos se validan por formato (png, jpg, pdf) y tamaño (máximo 5 MB). Se guardan en el volumen `uploads` y solo se entregan por Express a los participantes del ticket.
- Secretos en `.env`, que no se sube al repositorio. Se mantiene un `.env.example` actualizado.
- Cada etapa va en su rama y su pull request:
  - `feat/base-datos-auth`
  - `feat/asistente-tickets`
  - `feat/atencion-indicadores`
  - `docs/manual`
- Commits pequeños, en español y con prefijo (`feat:`, `fix:`, `docs:`, `chore:`).
- Al terminar cada etapa, entregar un resumen con los archivos creados o modificados, cómo probarlo y qué RF cubre.
- Diseño visual sencillo según los prototipos: menú lateral oscuro a la izquierda, área central clara y botones azules. Debe verse bien en celular.

## Roles y menú (navegación simple)
- **solicitante:** Nueva consulta · Mis tickets
- **agente:** Mis tickets (solo los asignados)
- **administrador:** Tickets (todos, con asignación) · Indicadores

## Estados del ticket (flujo fijo)
`Abierto → En proceso → Resuelto → Cerrado`

- Mientras el ticket está `Abierto`, el solicitante puede pasarlo a `Cancelado`.
- El agente mueve el ticket de `Abierto` a `En proceso` y de `En proceso` a `Resuelto`. Para marcarlo `Resuelto` tiene que escribir la solución.
- El solicitante confirma la solución, lo que pasa el ticket de `Resuelto` a `Cerrado`.
- No se permite ningún otro cambio de estado.

Cada cambio de estado se guarda en el historial con la fecha, la hora y el usuario responsable.

## Requerimientos funcionales (MVP)
| ID | Requerimiento | Rol |
|---|---|---|
| RF01 | Iniciar sesión con correo y contraseña (bcryptjs + JWT). Si las credenciales son inválidas o la cuenta está desactivada, no se crea sesión. | Todos |
| RF02 | Mostrar el menú según el rol (ver arriba). Los permisos se verifican en el backend. | Todos |
| RF03 | El asistente muestra los 5 departamentos con sus categorías y temas. Destaca el departamento del trabajador y permite consultar otras áreas. | Solicitante |
| RF04 | En cada paso del asistente hay botones Volver, Inicio y Cancelar. Cancelar termina la consulta sin crear ticket ni guardar nada. | Solicitante |
| RF05 | El asistente entrega la respuesta, la guía paso a paso o el PDF del tema y pregunta «¿Se resolvió tu consulta?». Si la respuesta es Sí, se registra la interacción como resuelta. | Solicitante |
| RF06 | Se deriva a atención humana si la respuesta es No, si el usuario elige «Mi problema no aparece» o si el tema es crítico. Un tema crítico se deriva directo, sin pasar por la guía. | Solicitante |
| RF07 | Se crea el ticket con área, tema, orientación recibida, descripción, tipo de solicitud (Incidencia o Solicitud de servicio) y prioridad (Baja, Media, Alta o Crítica). El código (ej. TCK-0001) se muestra solo después de guardar el ticket. | Solicitante |
| RF08 | Si el solicitante ya tiene un ticket abierto del mismo tema, se le avisa, pero puede crear uno nuevo igual. | Solicitante |
| RF09 | Mis tickets muestra solo los tickets propios, con código, tema, estado, prioridad y responsable. | Solicitante |
| RF10 | El administrador ve todos los tickets, ordenados por prioridad con los críticos primero, y asigna un agente a mano. El solicitante ve quién lo atiende. | Administrador |
| RF11 | El agente ve solo sus tickets asignados y los avanza según el flujo fijo. Debe escribir la solución para marcarlos Resuelto. | Agente |
| RF12 | El solicitante y el agente intercambian mensajes dentro del ticket. | Solicitante, agente |
| RF13 | Se pueden adjuntar capturas o documentos al ticket (png, jpg o pdf, hasta 5 MB). Solo los participantes los pueden ver. Quien subió un archivo puede eliminarlo mientras el ticket no esté Cerrado ni Cancelado. | Solicitante, agente |
| RF14 | El solicitante confirma la solución (Resuelto → Cerrado) o cancela el ticket mientras está Abierto. | Solicitante |
| RF15 | Se guarda el historial de cada cambio de estado, con fecha, hora y responsable. | Sistema |
| RF16 | Al cerrar el ticket, el solicitante puede valorar el asistente y la atención de 1 a 5. Es opcional. | Solicitante |
| RF17 | Panel de indicadores por departamento: % de consultas resueltas por autogestión, tickets por estado, tiempo promedio de resolución y valoración promedio. | Administrador |

## Fuera del MVP (no implementar)
- Pantallas para administrar usuarios, departamentos o guías.
- Clientes externos.
- Contraseñas temporales.
- Rechazo de la solución.
- Notificaciones.
- Formularios configurables.
- Auditoría ampliada.
- Asignación automática.

## Datos iniciales (`db/init.sql` o script de seed)
- **Departamentos:** Finanzas, Recursos Humanos, Marketing, Mantenimiento y TI.
- **Temas:** 2 o 3 por departamento, cada uno con su tipo de respuesta (texto, guía paso a paso o PDF), y al menos un tema crítico por área. Ejemplos: TI tiene «Sin acceso a la red» (crítico), «Restablecer contraseña de correo» (guía) e «Instalar impresora» (PDF). Finanzas tiene «Reembolso de gastos» (guía).
- **Cuentas:** todas con contraseña `Demo1234`, guardada con hash bcrypt.
  - `admin@demo.cl`
  - `agente1@demo.cl` (TI)
  - `agente2@demo.cl` (Finanzas)
  - `maria@demo.cl` (Finanzas)
  - `pedro@demo.cl` (TI)
  - `ana@demo.cl` (Recursos Humanos)
- **PDF de ejemplo:** se incluyen en `backend/resources/`.
