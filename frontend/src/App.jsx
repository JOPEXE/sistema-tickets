import { useState } from 'react';
import { api, getSession, setSession } from './api.js';
import Chat from './components/Chat.jsx';
import Panel from './components/Panel.jsx';
import Log from './components/Log.jsx';

function Login({ onLogin }) {
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  const submit = async e => {
    e.preventDefault();
    try { onLogin(await api('/auth/login', { method: 'POST', body: { username: u, password: p } })); }
    catch (x) { setErr(x.message); }
  };
  return (
    <form onSubmit={submit} className="card mx-auto mt-16 max-w-sm space-y-3">
      <h1 className="font-serif text-2xl font-bold">Iniciar sesión</h1>
      <p className="text-sm text-slate-500">Ingresa para usar el asistente de soporte.</p>
      <label className="block text-sm">Usuario<input className="input mt-1" value={u} onChange={e => setU(e.target.value)} autoFocus /></label>
      <label className="block text-sm">Contraseña<input className="input mt-1" type="password" value={p} onChange={e => setP(e.target.value)} /></label>
      {err && <p role="alert" className="text-sm text-coral">{err}</p>}
      <button className="btn w-full">Entrar</button>
      <p className="text-xs text-slate-500">Prueba: <b>usuario / 1234</b> · <b>admin / admin</b></p>
    </form>
  );
}

export default function App() {
  const [session, setS] = useState(getSession());
  const [view, setView] = useState('chat');
  const login = s => { setSession(s); setS(s); setView(s.user.role === 'admin' ? 'panel' : 'chat'); };
  const logout = () => { setSession(null); setS(null); };
  const admin = session?.user.role === 'admin';
  const tabs = session ? [['chat', 'Asistente'], ['panel', admin ? 'Panel de tickets' : 'Mis tickets'], ...(admin ? [['log', 'Registro']] : [])] : [];

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 bg-navy px-5 py-3 text-white">
        <h1 className="font-serif text-lg font-bold">Soporte · Asistente de tickets</h1>
        <nav className="flex gap-2">
          {tabs.map(([k, l]) => (
            <button key={k} onClick={() => setView(k)} aria-current={view === k}
              className={'rounded-lg border border-white/30 px-3 py-1 text-sm ' + (view === k ? 'border-teal bg-teal' : '')}>{l}</button>
          ))}
        </nav>
        {session && <div className="text-sm">{session.user.username} · {session.user.role} <button onClick={logout} className="ml-2 rounded-lg border border-white/30 px-2 py-0.5">Salir</button></div>}
      </header>
      <main className="mx-auto max-w-4xl p-4 sm:p-6">
        {!session ? <Login onLogin={login} /> : view === 'chat' ? <Chat user={session.user} onTickets={() => setView('panel')} />
          : view === 'panel' ? <Panel admin={admin} /> : <Log />}
      </main>
    </>
  );
}
