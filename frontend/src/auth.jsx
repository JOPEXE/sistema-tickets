import { createContext, useContext, useEffect, useState } from 'react';
import { getSession, setSession } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

// Ruta de inicio y menú de cada rol (RF02)
export const HOME = { solicitante: '/consulta', agente: '/mis-tickets', administrador: '/admin/tickets' };
export const MENU = {
  solicitante: [['/consulta', 'Nueva consulta'], ['/mis-tickets', 'Mis tickets']],
  agente: [['/mis-tickets', 'Mis tickets']],
  administrador: [['/admin/tickets', 'Tickets'], ['/admin/indicadores', 'Indicadores']],
};
export const ROLE_LABEL = { solicitante: 'Solicitante', agente: 'Agente', administrador: 'Administrador' };

export function AuthProvider({ children }) {
  const [session, setS] = useState(getSession());
  const login = s => { setSession(s); setS(s); };
  const logout = () => { setSession(null); setS(null); };
  useEffect(() => { window.addEventListener('sts-logout', logout); return () => window.removeEventListener('sts-logout', logout); }, []);
  return <Ctx.Provider value={{ user: session?.user || null, login, logout }}>{children}</Ctx.Provider>;
}
