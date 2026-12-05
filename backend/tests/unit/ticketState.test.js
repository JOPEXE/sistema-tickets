import { ACTIONS, FINAL, HttpError, allowedActions, relation } from '../../src/services/ticketState.js';

const STATUSES = ['Abierto', 'En proceso', 'Resuelto', 'Cerrado', 'Cancelado'];
const requester = { id: 1, role: 'solicitante' };
const agent = { id: 2, role: 'agente' };
const otherAgent = { id: 3, role: 'agente' };
const outsider = { id: 4, role: 'solicitante' };
const admin = { id: 5, role: 'administrador' };
const ticket = status => ({ id: 10, status, requester_id: 1, agent_id: 2 });
// Acciones de transición (sin assign, message, attach ni feedback)
const flow = (t, u) => allowedActions(t, u).filter(a => ACTIONS[a]);

describe('Máquina de estados: tabla de transiciones (RF11, RF14)', () => {
  test.each([
    ['start', 'Abierto', 'En proceso', 'agent'],
    ['resolve', 'En proceso', 'Resuelto', 'agent'],
    ['confirm', 'Resuelto', 'Cerrado', 'requester'],
    ['cancel', 'Abierto', 'Cancelado', 'requester'],
  ])('%s: %s → %s lo hace %s', (action, from, to, who) => {
    expect(ACTIONS[action]).toEqual({ from, to, who });
  });

  test('solo existen las 4 transiciones del flujo fijo', () => {
    expect(Object.keys(ACTIONS).sort()).toEqual(['cancel', 'confirm', 'resolve', 'start']);
  });

  test('Cerrado y Cancelado son estados finales y no son origen de ninguna transición', () => {
    expect(FINAL).toEqual(['Cerrado', 'Cancelado']);
    for (const a of Object.values(ACTIONS)) expect(FINAL).not.toContain(a.from);
  });

  test.each([
    ['Abierto', 'Resuelto'], ['Abierto', 'Cerrado'], ['En proceso', 'Cerrado'], ['En proceso', 'Cancelado'],
    ['En proceso', 'Abierto'], ['Resuelto', 'En proceso'], ['Resuelto', 'Cancelado'], ['Cerrado', 'Abierto'],
    ['Cancelado', 'Abierto'], ['Cerrado', 'Cancelado'],
  ])('transición prohibida %s → %s', (from, to) => {
    expect(Object.values(ACTIONS).some(a => a.from === from && a.to === to)).toBe(false);
  });

  test('cada estado tiene como máximo las acciones esperadas', () => {
    const byFrom = s => Object.entries(ACTIONS).filter(([, a]) => a.from === s).map(([k]) => k).sort();
    expect(byFrom('Abierto')).toEqual(['cancel', 'start']);
    expect(byFrom('En proceso')).toEqual(['resolve']);
    expect(byFrom('Resuelto')).toEqual(['confirm']);
    expect(byFrom('Cerrado')).toEqual([]);
    expect(byFrom('Cancelado')).toEqual([]);
  });
});

describe('relation: relación del usuario con el ticket', () => {
  test('solicitante dueño', () => expect(relation(ticket('Abierto'), requester)).toBe('requester'));
  test('agente asignado', () => expect(relation(ticket('Abierto'), agent)).toBe('agent'));
  test('administrador', () => expect(relation(ticket('Abierto'), admin)).toBe('admin'));
  test('solicitante ajeno y agente no asignado no tienen relación', () => {
    expect(relation(ticket('Abierto'), outsider)).toBeNull();
    expect(relation(ticket('Abierto'), otherAgent)).toBeNull();
  });
  test('ticket sin agente asignado', () => {
    expect(relation({ ...ticket('Abierto'), agent_id: null }, agent)).toBeNull();
  });
});

describe('allowedActions: permisos por rol, relación y estado (RF02, RF11, RF14)', () => {
  test('agente asignado: start en Abierto, resolve en En proceso, nada en Resuelto', () => {
    expect(flow(ticket('Abierto'), agent)).toEqual(['start']);
    expect(flow(ticket('En proceso'), agent)).toEqual(['resolve']);
    expect(flow(ticket('Resuelto'), agent)).toEqual([]);
  });

  test('solicitante dueño: cancel en Abierto, confirm en Resuelto', () => {
    expect(flow(ticket('Abierto'), requester)).toEqual(['cancel']);
    expect(flow(ticket('En proceso'), requester)).toEqual([]);
    expect(flow(ticket('Resuelto'), requester)).toEqual(['confirm']);
  });

  test.each(['Cerrado', 'Cancelado'])('en %s nadie puede avanzar, mensajear ni adjuntar', status => {
    for (const u of [requester, agent, admin, outsider]) {
      const acts = allowedActions(ticket(status), u);
      expect(acts).not.toContain('message');
      expect(acts).not.toContain('attach');
      expect(acts).not.toContain('assign');
      expect(flow(ticket(status), u)).toEqual([]);
    }
  });

  test('feedback solo para el solicitante dueño con ticket Cerrado y sin valoración previa', () => {
    expect(allowedActions(ticket('Cerrado'), requester, false)).toContain('feedback');
    expect(allowedActions(ticket('Cerrado'), requester, true)).not.toContain('feedback');
    expect(allowedActions(ticket('Cancelado'), requester, false)).not.toContain('feedback');
    expect(allowedActions(ticket('Cerrado'), agent, false)).not.toContain('feedback');
  });

  test('administrador solo puede asignar mientras el ticket no es final; no avanza el flujo', () => {
    for (const s of STATUSES) {
      const acts = allowedActions(ticket(s), admin);
      expect(acts.includes('assign')).toBe(!FINAL.includes(s));
      expect(flow(ticket(s), admin)).toEqual([]);
      expect(acts).not.toContain('message');
    }
  });

  test('usuario ajeno al ticket no tiene ninguna acción', () => {
    for (const s of STATUSES) {
      expect(allowedActions(ticket(s), outsider)).toEqual([]);
      expect(allowedActions(ticket(s), otherAgent)).toEqual([]);
    }
  });

  test('mensajes y adjuntos solo para solicitante y agente participantes con ticket abierto', () => {
    for (const s of ['Abierto', 'En proceso', 'Resuelto']) {
      expect(allowedActions(ticket(s), requester)).toEqual(expect.arrayContaining(['message', 'attach']));
      expect(allowedActions(ticket(s), agent)).toEqual(expect.arrayContaining(['message', 'attach']));
    }
  });

  test('el rol manda sobre la relación: un administrador que figura como agente del ticket no avanza el flujo', () => {
    const t = { ...ticket('Abierto'), agent_id: admin.id };
    expect(flow(t, admin)).toEqual([]);
  });

  test('un agente no puede confirmar ni cancelar como si fuera solicitante', () => {
    const t = { ...ticket('Resuelto'), requester_id: agent.id, agent_id: 99 };
    expect(flow(t, agent)).toEqual([]);
  });
});

describe('HttpError', () => {
  test('conserva estado HTTP y mensaje', () => {
    const e = new HttpError(409, 'conflicto');
    expect(e).toBeInstanceOf(Error);
    expect(e.status).toBe(409);
    expect(e.message).toBe('conflicto');
  });
});
