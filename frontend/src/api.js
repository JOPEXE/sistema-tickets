const BASE = import.meta.env.VITE_API_URL || '/api';
const KEY = 'sts_session';
export const getSession = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const setSession = s => (s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY));

export async function api(path, { method = 'GET', body, headers } = {}) {
  const s = getSession();
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(s ? { Authorization: 'Bearer ' + s.token } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  // Sesión vencida: se cierra la sesión (el login propio responde 401 sin sesión previa)
  if (res.status === 401 && s) { setSession(null); window.dispatchEvent(new Event('sts-logout')); }
  if (!res.ok) throw new Error(data.error || 'Error de servidor');
  return data;
}

// Descarga un archivo protegido con el token y lo abre como blob en una pestaña nueva
export async function openProtected(url) {
  const s = getSession();
  const res = await fetch(url, { headers: s ? { Authorization: 'Bearer ' + s.token } : {} });
  if (!res.ok) throw new Error('No se pudo abrir el documento');
  window.open(URL.createObjectURL(await res.blob()), '_blank');
}

// Sube un archivo (multipart) al ticket; el navegador define el Content-Type
export async function uploadFile(path, file) {
  const s = getSession();
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(BASE + path, { method: 'POST', headers: s ? { Authorization: 'Bearer ' + s.token } : {}, body: fd });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && s) { setSession(null); window.dispatchEvent(new Event('sts-logout')); }
  if (!res.ok) throw new Error(data.error || 'No se pudo subir el archivo');
  return data;
}

// Descarga un adjunto protegido (con token) y lo guarda con su nombre original
export async function downloadProtected(path, name) {
  const s = getSession();
  const res = await fetch(BASE + path, { headers: s ? { Authorization: 'Bearer ' + s.token } : {} });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'No se pudo descargar el archivo');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
