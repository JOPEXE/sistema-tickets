# Pruebas automatizadas del backend

Complementan al [plan de pruebas](plan-de-pruebas.md) (manual). Usan Jest y Supertest y están en `backend/tests/`:

- `tests/unit/`: pruebas unitarias puras (sin base de datos).
- `tests/integration/`: pruebas de la API con Supertest contra una base PostgreSQL real de pruebas.
- `tests/support/`: preparación de la base (recrea el esquema desde `db/init.sql` y crea las cuentas de prueba con `init()`).

La app Express se exporta desde `backend/src/app.js` sin llamar a `listen`; `backend/src/index.js` solo hace `init()` y `listen`.

## Cómo ejecutarlas

### Solo unitarias (no requiere base de datos)
```bash
cd backend
npm install
npm test
```
Si `TEST_DATABASE_URL` no está definida, las pruebas de integración se omiten y se muestra el aviso «TEST_DATABASE_URL no está definida».

### Unitarias e integración
1. Levantar un PostgreSQL desechable:
   ```bash
   docker run -d --name pg-test -e POSTGRES_PASSWORD=test -p 5433:5432 postgres:16-alpine
   ```
2. Definir la variable y ejecutar:
   ```bash
   cd backend
   export TEST_DATABASE_URL=postgres://postgres:test@localhost:5433/postgres      # bash
   # PowerShell: $env:TEST_DATABASE_URL = "postgres://postgres:test@localhost:5433/postgres"
   npm test
   ```
3. Al terminar: `docker rm -f pg-test`.

Atención: antes de la suite se ejecuta `DROP SCHEMA public CASCADE` sobre `TEST_DATABASE_URL`. Úsala solo con una base desechable, nunca con la base de la aplicación.

Los adjuntos de las pruebas se guardan en una carpeta temporal (`UPLOAD_DIR`) que se borra al terminar. Las pruebas corren en serie (`--runInBand`) porque comparten la misma base.

Scripts: `npm test` (todo), `npm run test:unit` y `npm run test:integration`.

## Resultados (ejecución real)
Node 20, PostgreSQL 16, Jest 30 (9 de diciembre de 2026). Con `TEST_DATABASE_URL`:

| Suite | Pruebas | Resultado |
|---|---|---|
| `unit/ticketState.test.js` | 33 | 33 aprobadas |
| `integration/auth.test.js` | 20 | 20 aprobadas |
| `integration/assistant.test.js` | 9 | 9 aprobadas |
| `integration/tickets.test.js` | 26 | 26 aprobadas |
| `integration/flow.test.js` | 24 | 24 aprobadas |
| `integration/messages.test.js` | 11 | 11 aprobadas |
| `integration/attachments.test.js` | 27 | 27 aprobadas |
| `integration/metrics.test.js` | 11 | 11 aprobadas |
| **Total** | **161** | **161 aprobadas, 0 fallidas, 0 omitidas (≈ 12 s)** |

Sin `TEST_DATABASE_URL`: 33 aprobadas (unitarias) y 128 omitidas (integración), 0 fallidas.

## Qué no se prueba de forma automática
- El frontend (se prueba a mano según el plan de pruebas: CP03 menú, CP05 botones del asistente, CP22 vista móvil).
- La regla «la solución es obligatoria para Resuelto» y la validación de adjuntos por extensión, tipo y firma viven dentro de la transacción y de la ruta, así que se prueban en integración y no como funciones puras.
