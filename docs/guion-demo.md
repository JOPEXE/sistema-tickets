# Guion de la demostración

Duración: unos 12 a 14 minutos. Recorre los tres roles con un mismo ticket, de principio a fin, termina en Indicadores y en la vista de celular, y cierra mostrando los **límites**: lo que el sistema no deja hacer.

Los datos que ya existen (12 tickets y 10 consultas resueltas) son **datos de demostración**, creados con `scripts/seed-demo.mjs`. Dilo al principio: así Indicadores no está vacío y el tiempo promedio es creíble.

## Preparación (el día anterior, 13 de diciembre)
1. Abrir Docker Desktop y esperar a que diga «running».
2. Desde la carpeta del proyecto:
   ```powershell
   docker compose down -v
   docker compose up -d --build
   ```
3. Esperar unos 10 segundos y comprobar que quedó listo: `docker compose ps` (el servicio `db` en `healthy`) y `docker compose logs backend --tail 2` (debe decir «API lista»).
4. Cargar los datos de demostración, **una sola vez**:
   ```powershell
   node scripts/seed-demo.mjs
   ```
   El script se niega a correr si la base ya tiene datos. Si hiciste un ensayo completo, repite los pasos 2 a 4.
5. Generar los archivos de prueba y comprobar los límites (no cambia ningún dato, se puede repetir):
   ```powershell
   node scripts/demo-limites.mjs --archivos
   ```
   Debe terminar con «36 de 36 intentos rechazados» y «no se guardó nada». Deja en `demo-archivos/`: `captura.png` (válido), `notas.txt` (formato no permitido), `falso.png` (texto renombrado a .png) y `grande.pdf` (5,5 MB). Cópialos al escritorio.
6. Abrir `http://localhost:8080` en Chrome o Edge, con ventanas emergentes permitidas para ese sitio (el PDF del asistente se abre en una pestaña nueva).

El 14 solo hace falta abrir Docker, esperar a que levante y abrir el navegador. **No** repitas `down -v` ese día: borraría los datos de demostración.

Cuentas (contraseña `Demo1234`): `maria@demo.cl` (solicitante, Finanzas), `admin@demo.cl` (administrador), `agente1@demo.cl` (Carlos Muñoz, TI).

## 1. Solicitante: el asistente (4 min)
Entra como **María Soto**. Llegas a **Nueva consulta**. El departamento propio, Finanzas, aparece arriba en «Tu departamento».

**a) Una consulta que se resuelve sola**
1. Finanzas → categoría **Gastos** → tema **Reembolso de gastos**.
2. Se muestra la guía con sus pasos. Responde **Sí** a «¿Se resolvió tu consulta?».
3. Aparece «Consulta registrada como resuelta» y no se crea ningún ticket. Presiona **Nueva consulta**.
4. Muestra los botones **← Volver**, **Inicio** y **Cancelar**, siempre visibles.

**b) Aviso de duplicado (opcional, 30 segundos)**
1. Finanzas → **Gastos** → **Rendición de caja chica** → **No**.
2. El formulario avisa «Posible duplicado» con el ticket TCK-0003 que ya tiene abierto, pero deja crear otro. Presiona **Cancelar**: no se guarda nada.

**c) Un problema crítico, en vivo**
1. **Inicio** → en «Otras áreas» elige **TI** → categoría **Red** → tema **Sin acceso a la red** (marcado como **Crítico**).
2. Va directo al formulario, sin guía, y la prioridad queda fija en **Crítica**.
3. Describe: «Desde esta mañana no tengo red en el segundo piso y no puedo trabajar». Presiona **Crear ticket**.
4. Recién ahí aparece el código, **TCK-0013** (si no hiciste ensayos). Presiona **Ver mis tickets** y muestra que ve solo los suyos. Cierra sesión.

## 2. Administrador: asignar (2 min)
Entra como **admin@demo.cl**. Llegas a **Tickets**.
1. La lista va por prioridad (Crítica, Alta, Media y Baja) y, dentro de cada nivel, los más antiguos primero. Por eso TCK-0005, TCK-0001 y TCK-0009 ya están arriba, y TCK-0013 aparece después con ellos, «Sin asignar» y «Abierto» hace un momento. Más abajo se ven las Altas (TCK-0006 y TCK-0012), las Medias y las Bajas.
2. Presiona **Críticos** y luego **Sin asignar** para mostrar los filtros (con «Sin asignar» quedan TCK-0009 y TCK-0013, entre otros). También está la lista «Todos los departamentos».
3. En TCK-0013 elige **Carlos Muñoz · TI** en «Elige un agente» y presiona **Asignar**. Cierra sesión.

## 3. Agente: atender (2 min)
Entra como **agente1@demo.cl**. Llegas a **Mis tickets**: solo ve los suyos y arriba tiene sus contadores.
1. Abre TCK-0013. Presiona **Comenzar atención** (pasa a En proceso).
2. En **Mensajes** escribe «Estoy revisando el switch del segundo piso» y **Enviar**.
3. En **Adjuntos** presiona **Adjuntar archivo** y sube `captura.png`. Luego intenta `grande.pdf` («supera el máximo de 5 MB») y `falso.png` («Formato no permitido»: el backend revisa el contenido, no solo la extensión).
4. **Marcar como resuelto**: sin escribir nada no deja continuar. Escribe «Se reinició el switch y se restableció el servicio» y **Guardar y marcar como resuelto**.
5. Muestra el **Historial** a la derecha: cada cambio con fecha, hora y responsable. Cierra sesión.

## 4. Solicitante: confirmar y valorar (1 min)
Entra otra vez como **María**. En **Mis tickets**, TCK-0013 aparece Resuelto, con el responsable.
1. Ábrelo, lee la solución y presiona **Confirmar solución**: pasa a Cerrado.
2. Aparece «¿Cómo fue tu experiencia?». Da estrellas al **Asistente** y a la **Atención del agente** y presiona **Enviar valoración**. Es opcional, también existe **Omitir**.
3. Cierra sesión.

## 5. Administrador: Indicadores y celular (2 min)
Entra como **admin@demo.cl** y abre **Indicadores**.
1. Arriba: **% autogestión**, **Tickets abiertos**, **Tiempo promedio de resolución** y **Valoración media**.
2. En la tabla, el detalle por departamento y la fila de total. Con la lista «Departamento» puedes mirar un solo área.
3. Señala el efecto de lo que acabas de hacer: la consulta resuelta del paso 1a y el ticket recién cerrado ya cuentan.
4. **Celular:** F12 → icono de dispositivo → elige un teléfono. Abre el menú con el botón **Menú**; el listado pasa a tarjetas.

## 6. Límites (2 min)
Lo que el sistema **no** deja hacer. Primero en la interfaz, en vivo:
1. **Cuenta desactivada (RF01):** en el login, `luis@demo.cl` con `Demo1234` → «Correo o contraseña incorrectos». La cuenta existe, pero está desactivada.
2. **Flujo fijo (RF14):** como **María**, abre TCK-0001 (En proceso): no aparece **Cancelar ticket**, porque solo se cancela mientras está Abierto. En TCK-0003 (Abierto) sí aparece.
3. **Ticket cerrado:** en TCK-0002 (Cerrado) ya no se pueden escribir mensajes ni adjuntar, y la valoración aparece como ya enviada.
4. **Adjuntos (RF13):** en TCK-0001 María ve el botón **Eliminar** junto a su `captura-pantalla.png`. Como **agente2@demo.cl** (Camila), en el mismo ticket, ese archivo no se puede eliminar: solo lo borra quien lo subió.

Luego, para mostrar que no basta con ocultar botones, en una terminal:
```powershell
node scripts/demo-limites.mjs
```
Intenta por la API, saltándose la interfaz, 36 acciones prohibidas: solicitante pidiendo Indicadores, agente abriendo un ticket de otra área, saltos de estado, resolver sin solución, adjuntos inválidos, valorar dos veces o con 7 estrellas, etc. Cada línea muestra el código y el mensaje del backend. Termina comparando tickets e indicadores: quedaron exactamente igual.

| Límite | Dónde se ve |
|---|---|
| Contraseña incorrecta o cuenta desactivada | Login (`luis@demo.cl`) |
| Cada rol solo ve su menú y sus tickets | Interfaz y script |
| Solo `Abierto → En proceso → Resuelto → Cerrado` y `Abierto → Cancelado` | Botones del detalle y script |
| Resuelto exige la solución | Paso 3.4 y script |
| Adjuntos: solo png/jpg/pdf, contenido real y máximo 5 MB | Paso 3.3 y script |
| Borrar adjunto: solo quien lo subió y con el ticket abierto | Paso 6.4 y script |
| Ticket Cerrado o Cancelado: sin mensajes ni adjuntos | Paso 6.3 y script |
| Valoración de 1 a 5, una sola vez y solo con el ticket Cerrado | Paso 4.2 y script |
| Descripción obligatoria, hasta 2000 caracteres | Script |

## Cierre (1 min): seguridad
- Permisos por rol verificados en el backend, no solo ocultando botones.
- Adjuntos validados por formato, contenido real y tamaño, y entregados solo a quienes participan en el ticket.
- Límite de 8 intentos fallidos de login, cabeceras de seguridad y backend sin root en Docker. Detalle en el README. **No lo muestres en vivo**: bloquearía tu propio login.

## Si algo sale mal
| Problema | Qué hacer |
|---|---|
| «Demasiados intentos» al iniciar sesión | `docker compose restart backend` y espera 10 segundos. Las sesiones abiertas se cierran. |
| La página no carga | `docker compose ps`. Si falta un servicio, `docker compose up -d`. |
| La sesión se cierra sola | Pasó un reinicio del backend. Vuelve a entrar. |
| El PDF del asistente no se abre | Permite las ventanas emergentes de `localhost:8080`. |
| El código del ticket no es TCK-0013 | Hubo tickets de ensayo. No importa: usa el código que muestre. |
| Los datos quedaron mezclados por ensayos | `docker compose down -v`, `docker compose up -d --build` y `node scripts/seed-demo.mjs`. |
| `demo-limites.mjs` dice «Faltan los datos de demostración» | Corre antes `node scripts/seed-demo.mjs`. Si hubo ensayos que cerraron TCK-0001 o TCK-0007, reinicia la base como en la fila anterior. |

Plan B: un video corto del recorrido completo, grabado antes, para mostrarlo si Docker o el navegador fallan.
