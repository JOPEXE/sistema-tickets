# Plan de pruebas

Pruebas funcionales del MVP, hechas por el equipo durante el desarrollo, con la API (curl) y desde el navegador. Se usaron las cuentas de prueba con contraseña `Demo1234`.

| ID | RF | Pasos | Resultado esperado | Resultado obtenido |
|---|---|---|---|---|
| CP01 | RF01 | Iniciar sesión con `maria@demo.cl` y `Demo1234` | Entra y llega a «Nueva consulta» | Aprobado |
| CP02 | RF01 | Iniciar sesión con contraseña incorrecta | Mensaje «Correo o contraseña incorrectos» y no se crea sesión | Aprobado |
| CP03 | RF02 | Entrar con cada rol y revisar el menú | Solicitante: Nueva consulta y Mis tickets. Agente: Mis tickets. Administrador: Tickets e Indicadores | Aprobado |
| CP04 | RF02 | Con sesión de solicitante, llamar `GET /api/metrics` y abrir `/admin/tickets` | La API responde 403 y la pantalla redirige al inicio del rol | Aprobado |
| CP05 | RF03, RF04 | Abrir Nueva consulta y recorrer área, categoría y tema usando Volver, Inicio y Cancelar | Se ven 5 departamentos con el propio destacado; los botones funcionan y Cancelar no crea nada | Aprobado |
| CP06 | RF05 | Elegir «Reembolso de gastos» y responder Sí | Muestra la guía con pasos y registra la consulta como resuelta, sin ticket | Aprobado |
| CP07 | RF06, RF07 | Elegir un tema normal, responder No y crear el ticket | Se crea el ticket y el código TCK-000X se muestra solo después de guardar | Aprobado |
| CP08 | RF06 | Elegir «Mi problema no aparece» | Va directo al formulario de derivación | Aprobado |
| CP09 | RF06, RF07 | Elegir un tema crítico («Sin acceso a la red») | Va directo al formulario, sin guía, con prioridad Crítica fija | Aprobado |
| CP10 | RF08 | Crear dos tickets del mismo tema con el mismo usuario | Aparece el aviso «Posible duplicado» y deja crear el segundo | Aprobado |
| CP11 | RF09 | Entrar a Mis tickets con `maria@demo.cl` y con `pedro@demo.cl` | Cada uno ve solo sus tickets, con código, tema, estado, prioridad y responsable | Aprobado |
| CP12 | RF10 | Como administrador, filtrar y asignar `agente1@demo.cl` a un ticket | Los críticos salen primero; el ticket queda asignado y el solicitante ve al responsable | Aprobado |
| CP13 | RF11, RF15 | Como agente, Comenzar atención y luego Marcar como resuelto con solución | Pasa Abierto → En proceso → Resuelto y cada cambio queda en el historial | Aprobado |
| CP14 | RF11 | Marcar como resuelto sin escribir solución, y probar un salto de estado por API | La solución vacía se rechaza (400) y el salto no permitido da 409 | Aprobado |
| CP15 | RF12 | Intercambiar mensajes entre solicitante y agente en un ticket | Los mensajes aparecen en orden con autor y fecha | Aprobado |
| CP16 | RF13 | Adjuntar un png, un jpg y un pdf menores a 5 MB y descargarlos | Se suben y descargan con el nombre original | Aprobado |
| CP17 | RF13 | Subir un .exe, un archivo de más de 5 MB y un .png falso (texto renombrado) | Los tres se rechazan con mensaje de error y no se guardan | Aprobado |
| CP18 | RF13 | Descargar un adjunto con un usuario que no participa del ticket | Responde 403 | Aprobado |
| CP19 | RF14 | Cancelar un ticket Abierto; en otro, confirmar la solución de uno Resuelto | Quedan en Cancelado y Cerrado respectivamente; un ticket En proceso no se puede cancelar | Aprobado |
| CP20 | RF16 | Valorar un ticket Cerrado con 1 a 5 estrellas y un comentario; repetir | Se guarda la valoración; el segundo intento se rechaza | Aprobado |
| CP21 | RF17 | Entrar a Indicadores como administrador | Muestra % autogestión, tickets por estado, tiempo promedio y valoración, por departamento y total | Aprobado |
| CP22 | RF02 | Abrir la aplicación en un celular (o vista móvil del navegador) | El menú se abre con el botón Menú y las pantallas se ven sin desbordar | Aprobado |

## Pruebas automatizadas
Además de las pruebas manuales anteriores, el backend tiene pruebas automatizadas con Jest y Supertest (ver [pruebas automatizadas](pruebas-automatizadas.md) para ejecutarlas). Relación entre archivos de prueba, requerimientos y casos manuales:

| Archivo (`backend/tests/`) | RF cubiertos | Casos manuales relacionados |
|---|---|---|
| `unit/ticketState.test.js` | RF11, RF14, RF15 (tabla de transiciones y permisos por rol) | CP13, CP14, CP19 |
| `integration/auth.test.js` | RF01, RF02 | CP01, CP02, CP04 |
| `integration/assistant.test.js` | RF03, RF05, RF06 | CP05, CP06 |
| `integration/tickets.test.js` | RF06, RF07, RF08, RF09, RF10 | CP07, CP09, CP10, CP11, CP12 |
| `integration/flow.test.js` | RF11, RF14, RF15, RF16 | CP13, CP14, CP19, CP20 |
| `integration/messages.test.js` | RF12 | CP15 |
| `integration/attachments.test.js` | RF13 | CP16, CP17, CP18 |
| `integration/metrics.test.js` | RF17 | CP21 |

RF04 (botones del asistente) solo se prueba a mano (CP05), igual que CP03 y CP22.
