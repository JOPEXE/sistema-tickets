-- Esquema completo del MVP (PostgreSQL 16). Los usuarios los crea el backend al arrancar (bcrypt).

CREATE TABLE departments (
  id SERIAL PRIMARY KEY,
  name VARCHAR(60) UNIQUE NOT NULL,
  icon VARCHAR(8)
);

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(120) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(15) NOT NULL CHECK (role IN ('solicitante','agente','administrador')),
  department_id INT REFERENCES departments(id),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE topics (
  id SERIAL PRIMARY KEY,
  department_id INT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  category VARCHAR(60) NOT NULL,
  title VARCHAR(120) NOT NULL,
  answer_type VARCHAR(10) NOT NULL CHECK (answer_type IN ('texto','guia','pdf')),
  answer TEXT NOT NULL,
  pdf_file VARCHAR(120),
  is_critical BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE guide_steps (
  id SERIAL PRIMARY KEY,
  topic_id INT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  step_order INT NOT NULL,
  body TEXT NOT NULL,
  UNIQUE (topic_id, step_order)
);

CREATE TABLE tickets (
  id SERIAL PRIMARY KEY,
  code VARCHAR(12) UNIQUE,
  idempotency_key VARCHAR(64) UNIQUE,  -- evita duplicar el ticket si el cliente reintenta
  requester_id INT NOT NULL REFERENCES users(id),
  agent_id INT REFERENCES users(id),
  department_id INT NOT NULL REFERENCES departments(id),
  topic_id INT REFERENCES topics(id),  -- NULL cuando elige «Mi problema no aparece»
  guidance_received TEXT,
  description TEXT NOT NULL,
  request_type VARCHAR(25) NOT NULL CHECK (request_type IN ('Incidencia','Solicitud de servicio')),
  priority VARCHAR(10) NOT NULL DEFAULT 'Media' CHECK (priority IN ('Baja','Media','Alta','Crítica')),
  status VARCHAR(12) NOT NULL DEFAULT 'Abierto' CHECK (status IN ('Abierto','En proceso','Resuelto','Cerrado','Cancelado')),
  solution TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ
);

-- Código legible TCK-0001 generado a partir del id
CREATE FUNCTION set_ticket_code() RETURNS trigger AS $$
BEGIN
  NEW.code := 'TCK-' || lpad(NEW.id::text, 4, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_ticket_code BEFORE INSERT ON tickets
  FOR EACH ROW EXECUTE FUNCTION set_ticket_code();

CREATE TABLE ticket_history (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  from_status VARCHAR(12),
  to_status VARCHAR(12) NOT NULL,
  changed_by INT NOT NULL REFERENCES users(id),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ticket_messages (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_id INT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ticket_attachments (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  uploaded_by INT NOT NULL REFERENCES users(id),
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE interactions (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id),
  topic_id INT REFERENCES topics(id),
  ticket_id INT REFERENCES tickets(id),
  result VARCHAR(10) NOT NULL CHECK (result IN ('resuelta','derivada')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE feedback (
  id SERIAL PRIMARY KEY,
  ticket_id INT UNIQUE NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  bot_score INT CHECK (bot_score BETWEEN 1 AND 5),
  agent_score INT CHECK (agent_score BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_department ON tickets(department_id);
CREATE INDEX idx_tickets_requester ON tickets(requester_id);
CREATE INDEX idx_tickets_agent ON tickets(agent_id);
CREATE INDEX idx_history_ticket ON ticket_history(ticket_id);
CREATE INDEX idx_messages_ticket ON ticket_messages(ticket_id);

-- Datos iniciales
INSERT INTO departments(name, icon) VALUES
  ('Finanzas','💰'),('Recursos Humanos','👥'),('Marketing','📣'),('Mantenimiento','🧰'),('TI','💻');

INSERT INTO topics(department_id, category, title, answer_type, answer, pdf_file, is_critical)
SELECT d.id, t.category, t.title, t.answer_type, t.answer, t.pdf_file, t.is_critical
FROM departments d JOIN (VALUES
 ('Finanzas','Gastos','Reembolso de gastos','guia','Sigue estos pasos para solicitar el reembolso de un gasto. Plazo habitual: 5 días hábiles.',NULL,false),
 ('Finanzas','Gastos','Rendición de caja chica','texto','Entrega los comprobantes originales dentro de 3 días hábiles y completa el formulario de rendición.',NULL,false),
 ('Finanzas','Pagos','Pago urgente a proveedor bloqueado','texto','Si un pago a proveedor está bloqueado y afecta la operación, requiere atención inmediata de Finanzas.',NULL,true),
 ('Recursos Humanos','Permisos','Solicitud de vacaciones','guia','Ingresa la solicitud con al menos 15 días de anticipación.',NULL,false),
 ('Recursos Humanos','Documentos','Certificado de antigüedad','texto','Descárgalo desde el portal del colaborador, sección Documentos. Se genera al instante.',NULL,false),
 ('Recursos Humanos','Permisos','Licencia médica','texto','Avisa a tu jefatura el mismo día y envía la licencia a Recursos Humanos dentro de 48 horas. Si hay un accidente laboral, requiere atención inmediata.',NULL,true),
 ('Marketing','Comunicación','Solicitud de material gráfico','guia','Completa el brief para que el equipo de Marketing prepare tu pieza. Respuesta en 2 días hábiles.',NULL,false),
 ('Marketing','Identidad','Uso de logo y manual de marca','pdf','Consulta el manual de marca con las versiones oficiales del logo, colores y tipografías.','manual-marca.pdf',false),
 ('Marketing','Comunicación','Publicación errónea en redes sociales','texto','Si se publicó información incorrecta en un canal oficial, debe corregirse de inmediato.',NULL,true),
 ('Mantenimiento','Instalaciones','Falla en oficina','texto','Indica la ubicación exacta y qué ocurre. Las fallas menores se atienden en 48 horas.',NULL,false),
 ('Mantenimiento','Servicios','Limpieza especial o reserva de sala','guia','Solicítala con 24 horas de anticipación.',NULL,false),
 ('Mantenimiento','Instalaciones','Fuga de agua o falla eléctrica','texto','Una fuga de agua o falla eléctrica es un riesgo para las personas y las instalaciones. Se deriva directo a atención humana.',NULL,true),
 ('TI','Accesos','Restablecer contraseña de correo','guia','Sigue estos pasos para recuperar el acceso a tu correo corporativo.',NULL,false),
 ('TI','Equipos','Instalar impresora','pdf','Descarga la guía de instalación de la impresora de la oficina.','instalar-impresora.pdf',false),
 ('TI','Red','Sin acceso a la red','texto','La falta de acceso a la red impide trabajar. Se deriva directo a atención humana.',NULL,true)
) AS t(dept, category, title, answer_type, answer, pdf_file, is_critical) ON t.dept = d.name;

INSERT INTO guide_steps(topic_id, step_order, body)
SELECT tp.id, s.n, s.body FROM topics tp JOIN (VALUES
 ('Reembolso de gastos',1,'Reúne la boleta o factura original del gasto.'),
 ('Reembolso de gastos',2,'Ingresa al portal interno y abre «Nuevo reembolso».'),
 ('Reembolso de gastos',3,'Adjunta el comprobante e indica el centro de costo.'),
 ('Reembolso de gastos',4,'Envía la solicitud y espera la aprobación de tu jefatura.'),
 ('Solicitud de vacaciones',1,'Ingresa al portal del colaborador, sección Vacaciones.'),
 ('Solicitud de vacaciones',2,'Elige las fechas de inicio y término.'),
 ('Solicitud de vacaciones',3,'Envía la solicitud; tu jefatura la recibirá para aprobarla.'),
 ('Solicitud de material gráfico',1,'Descarga el formato de brief desde la carpeta compartida de Marketing.'),
 ('Solicitud de material gráfico',2,'Indica objetivo, formato y fecha de entrega.'),
 ('Solicitud de material gráfico',3,'Envía el brief al correo de Marketing.'),
 ('Limpieza especial o reserva de sala',1,'Revisa la disponibilidad en el calendario de salas.'),
 ('Limpieza especial o reserva de sala',2,'Reserva el horario o indica la sala que requiere limpieza.'),
 ('Limpieza especial o reserva de sala',3,'Confirma el motivo con 24 horas de anticipación.'),
 ('Restablecer contraseña de correo',1,'Ingresa a la página de acceso del correo corporativo.'),
 ('Restablecer contraseña de correo',2,'Haz clic en «¿Olvidaste tu contraseña?».'),
 ('Restablecer contraseña de correo',3,'Ingresa tu correo y sigue el enlace que recibirás en tu correo alternativo.'),
 ('Restablecer contraseña de correo',4,'Crea una contraseña nueva de al menos 10 caracteres.')
) AS s(title, n, body) ON s.title = tp.title;
