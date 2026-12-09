# Manual de usuario

Sistema de autogestión y tickets de soporte («Mesa de Ayuda»). Se usa desde el navegador en http://localhost:8080. Funciona en computador y en celular. En celular el menú lateral se abre con el botón **Menú** y se cierra con **Cerrar**.

## Iniciar y cerrar sesión (todos los roles)
1. Abre la página e ingresa tu **Correo** y tu **Contraseña**.
2. Presiona **Entrar**. Si los datos están mal aparece «Correo o contraseña incorrectos».
3. Según tu rol llegas a tu pantalla inicial. La sesión dura 8 horas.
4. Para salir, presiona **Cerrar sesión** abajo en el menú lateral. Ahí también ves tu nombre, rol y departamento.

Cuentas de prueba (contraseña `Demo1234`): `maria@demo.cl`, `pedro@demo.cl` y `ana@demo.cl` (solicitantes), `agente1@demo.cl` y `agente2@demo.cl` (agentes), `admin@demo.cl` (administrador).

## Estados del ticket
`Abierto → En proceso → Resuelto → Cerrado`. Mientras está Abierto, el solicitante puede dejarlo en `Cancelado`. No hay otros cambios de estado.

## Solicitante
Menú: **Nueva consulta** y **Mis tickets**.

### Hacer una consulta al asistente
1. Entra a **Nueva consulta**.
2. Elige el área. Tu departamento aparece arriba, en «Tu departamento», y el resto en «Otras áreas».
3. Elige una categoría y luego un tema. Los temas críticos tienen la marca **Crítico**.
4. Lee la respuesta. Según el tema es un texto, una guía con pasos numerados o un PDF (botón **Abrir documento PDF**).
5. Responde «¿Se resolvió tu consulta?»:
   - **Sí**: aparece «Consulta registrada como resuelta». No se crea ticket. Puedes presionar **Nueva consulta**.
   - **No**: pasa al formulario de derivación.
6. En cualquier paso puedes usar **← Volver**, **Inicio** o **Cancelar**. Cancelar termina la consulta sin crear nada.

Si tu problema no está en la lista, elige **Mi problema no aparece** (en categorías o en temas). Si el tema es crítico, el asistente te lleva directo al formulario, sin mostrar la guía.

### Crear un ticket
1. En «Derivar a atención humana» revisa el Área, el Tema y la Orientación recibida.
2. Si ya tienes un ticket abierto del mismo tema, aparece el aviso «Posible duplicado». Puedes crear uno nuevo igualmente.
3. Escribe el problema en **Describe tu problema** (máximo 2000 caracteres).
4. Elige el **Tipo de solicitud** (Incidencia o Solicitud de servicio) y la **Prioridad** (Baja, Media, Alta o Crítica). En los temas críticos la prioridad queda fija en Crítica.
5. Presiona **Crear ticket**. Recién ahí se muestra el código, por ejemplo «Ticket creado: TCK-0001».
6. Con **Ver mis tickets** vas al listado, o con **Nueva consulta** empiezas otra.

### Seguir tus tickets
1. Entra a **Mis tickets**. Verás solo los tuyos, con Código, Tema, Área, Estado, Prioridad, Responsable y Fecha. «Responsable» muestra qué agente lo atiende («Sin asignar» si aún no tiene).
2. Haz clic en un ticket para ver el detalle: descripción, solución, historial de estados, mensajes y adjuntos.

### Escribir mensajes y adjuntar archivos
1. Dentro del ticket, en **Mensajes**, escribe en «Escribe un mensaje» y presiona **Enviar**.
2. En **Adjuntos** presiona **Adjuntar archivo** y elige un archivo png, jpg o pdf de hasta 5 MB. Si el formato o el tamaño no sirven, aparece un mensaje de error.
3. Para bajar un archivo, presiona **Descargar**.
4. Si subiste un archivo por error, presiona **Eliminar** a su lado y confirma. Solo puedes eliminar los archivos que subiste tú, y no se puede deshacer.
5. Solo el solicitante y el agente del ticket pueden escribir, adjuntar y eliminar sus adjuntos, y solo mientras el ticket no esté Cerrado ni Cancelado.

### Cancelar un ticket
1. Solo se puede cuando el estado es **Abierto**.
2. Presiona **Cancelar ticket** y luego **Sí, cancelar ticket**. Para arrepentirte, **No, volver**. No se puede deshacer.

### Confirmar la solución y valorar
1. Cuando el agente marca el ticket como **Resuelto**, lee la solución y presiona **Confirmar solución**. El ticket pasa a **Cerrado**.
2. Aparece «¿Cómo fue tu experiencia?». Puedes dar de 1 a 5 estrellas a **Asistente** y a **Atención del agente**, y dejar un comentario opcional.
3. Presiona **Enviar valoración**, o **Omitir** si no quieres valorar. La valoración se puede enviar una sola vez.

## Agente
Menú: **Mis tickets**. Solo ves los tickets que el administrador te asignó, ordenados por prioridad (Crítica, Alta, Media y Baja).

1. Entra a **Mis tickets** y abre un ticket. Revisa la descripción, los mensajes y los adjuntos.
2. Si está **Abierto**, presiona **Comenzar atención**. Pasa a **En proceso**.
3. Puedes conversar con el solicitante en **Mensajes** y adjuntar archivos con **Adjuntar archivo**.
4. Cuando lo resuelvas, presiona **Marcar como resuelto**.
5. Escribe cómo se resolvió en **Solución** (es obligatorio) y presiona **Guardar y marcar como resuelto**. Con **Volver** te devuelves sin guardar.
6. El ticket queda **Resuelto** y espera que el solicitante lo confirme.

## Administrador
Menú: **Tickets** e **Indicadores**.

### Asignar tickets
1. Entra a **Tickets**. Verás todos los tickets ordenados por prioridad (los críticos primero, luego Alta, Media y Baja) y, dentro de cada nivel, los más antiguos primero.
2. Filtra con los botones **Todos**, **Sin asignar** y **Críticos**, o con la lista «Todos los departamentos».
3. En el ticket que quieras, elige un agente en **Elige un agente** y presiona **Asignar**. El solicitante verá el nombre del agente como responsable.
4. Puedes cambiar el agente mientras el ticket no esté Cerrado ni Cancelado.
5. Haz clic en el código del ticket para ver su detalle (solo lectura).

### Ver indicadores
1. Entra a **Indicadores**.
2. Arriba están los datos totales: **% autogestión**, **Tickets abiertos**, **Tiempo promedio de resolución** y **Valoración media**.
3. La tabla muestra por departamento las consultas, el porcentaje de autogestión, los tickets por estado, el tiempo promedio y las valoraciones del asistente y del agente. La última fila es el total.
4. Con la lista «Departamento» puedes ver un solo departamento.

## Mensajes de error frecuentes
| Mensaje | Qué significa |
|---|---|
| Sesión inválida o expirada | Pasaron las 8 horas o el token no sirve. Vuelve a iniciar sesión. |
| No tienes permiso para esta acción | Tu rol no permite esa operación. |
| Formato no permitido. Solo se aceptan archivos png, jpg o pdf | El archivo no es png, jpg o pdf, o su contenido no coincide con su extensión. |
| El archivo supera el máximo de 5 MB | Usa un archivo más liviano. |
| Escribe la solución para marcar el ticket como resuelto | Falta el texto de la solución. |
| Demasiados intentos. Intenta de nuevo en unos minutos | Hubo 8 intentos fallidos de inicio de sesión desde tu equipo. Espera 15 minutos o pide reiniciar el backend. |
