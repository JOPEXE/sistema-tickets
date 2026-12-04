const BASE = import.meta.env.VITE_API_URL || '/api';
const KEY = 'sts_session';
export const getSession = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const setSession = s => (s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY));

export async function api(path, { method = 'GET', body } = {}) {
  const s = getSession();
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(s ? { Authorization: 'Bearer ' + s.token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && s) { setSession(null); window.location.reload(); }
  if (!res.ok) throw new Error(data.error || 'Error de servidor');
  return data;
}
