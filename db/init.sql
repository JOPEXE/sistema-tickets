CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(10) NOT NULL CHECK (role IN ('usuario','admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE departments (id SERIAL PRIMARY KEY, name VARCHAR(60) UNIQUE NOT NULL, icon VARCHAR(8));
CREATE TABLE topics (
  id SERIAL PRIMARY KEY,
  department_id INT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  title VARCHAR(120) NOT NULL,
  answer TEXT NOT NULL
);
CREATE TABLE tickets (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id),
  department_id INT NOT NULL REFERENCES departments(id),
  topic_id INT NOT NULL REFERENCES topics(id),
  description TEXT NOT NULL DEFAULT '',
  priority VARCHAR(10) NOT NULL DEFAULT 'Media' CHECK (priority IN ('Baja','Media','Alta','Crítica')),
  status VARCHAR(12) NOT NULL DEFAULT 'Abierto' CHECK (status IN ('Abierto','En Proceso','Resuelto','Cerrado')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE interactions (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id),
  type VARCHAR(30) NOT NULL,
  topic_id INT REFERENCES topics(id),
  ticket_id INT REFERENCES tickets(id),
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO departments(name, icon) VALUES ('Finanzas','💰'),('Recursos Humanos','👥'),('Marketing','📣'),('Mantención / Limpieza','🧹');

INSERT INTO topics(department_id, title, answer)
SELECT d.id, t.title, t.answer FROM departments d JOIN (VALUES
 ('Finanzas','Reembolso de gastos','Sube la boleta o factura en el portal interno, indica el centro de costo y espera la aprobación de tu jefatura. Plazo habitual: 5 días hábiles.'),
 ('Finanzas','Rendición de caja chica','Entrega los comprobantes originales dentro de 3 días y completa el formulario de rendición.'),
 ('Finanzas','Pago a proveedor','Revisa el estado de la factura en cuentas por pagar. Si figura Aprobada, se paga en el siguiente ciclo semanal.'),
 ('Recursos Humanos','Solicitud de vacaciones','Ingresa la solicitud en el portal con 15 días de anticipación; tu jefatura recibirá la notificación.'),
 ('Recursos Humanos','Certificado de antigüedad','Descárgalo desde el portal del colaborador, sección Documentos. Se genera al instante.'),
 ('Recursos Humanos','Licencias médicas','Avisa a tu jefatura el mismo día y envía la licencia a RR.HH. dentro de 48 horas.'),
 ('Marketing','Material gráfico','Completa el brief con objetivo, formato y fecha. El equipo responde en 2 días hábiles.'),
 ('Marketing','Uso de logo y marca','El manual de marca está en la carpeta compartida Identidad. Usa solo las versiones oficiales.'),
 ('Marketing','Publicación en redes','Envía texto e imágenes al calendario de contenidos con 3 días de anticipación.'),
 ('Mantención / Limpieza','Falla en oficina','Indica ubicación exacta y qué ocurre. Las fallas menores se atienden en 48 horas.'),
 ('Mantención / Limpieza','Limpieza especial','Solicítala con 24 horas de anticipación indicando sala y motivo.'),
 ('Mantención / Limpieza','Reserva de sala','Revisa disponibilidad en el calendario de salas y reserva el horario.')
) AS t(dept, title, answer) ON t.dept = d.name;
