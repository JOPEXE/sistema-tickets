import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../api.js';
import { HOME, useAuth } from '../auth.jsx';

export default function Login() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={HOME[user.role]} replace />;

  const submit = async e => {
    e.preventDefault();
    setErr('');
    if (!email.trim() || !password) return setErr('Ingresa tu correo y contraseña.');
    setBusy(true);
    try { login(await api('/auth/login', { method: 'POST', body: { email, password } })); }
    catch (x) { setErr(x.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <section className="flex flex-col justify-center bg-navy px-8 py-10 text-white md:w-1/2 md:px-16">
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-300">Mesa de Ayuda</p>
        <h1 className="mt-3 text-4xl font-bold leading-tight md:text-6xl">Resuelve tu consulta</h1>
        <p className="mt-4 max-w-md text-slate-300">Encuentra la respuesta al instante o pide ayuda a una persona del equipo.</p>
      </section>
      <section className="flex flex-1 items-center justify-center bg-slate-100 p-6">
        <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
          <h2 className="text-2xl font-bold">Iniciar sesión</h2>
          <p className="text-sm text-slate-500">Usa la cuenta que te entregó el administrador.</p>
          <label className="block text-sm font-medium">Correo
            <input className="input mt-1" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} autoFocus />
          </label>
          <label className="block text-sm font-medium">Contraseña
            <input className="input mt-1" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
          </label>
          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
          <button className="btn w-full" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
        </form>
      </section>
    </div>
  );
}
