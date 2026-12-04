import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { MENU, ROLE_LABEL, useAuth } from '../auth.jsx';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const link = ({ isActive }) =>
    'block rounded-lg px-3 py-2 text-sm font-medium ' + (isActive ? 'bg-brand text-white' : 'text-slate-300 hover:bg-white/10');

  return (
    <div className="min-h-screen md:flex">
      {/* Barra superior en celular */}
      <header className="flex items-center justify-between bg-navy px-4 py-3 text-white md:hidden">
        <span className="font-bold">Mesa de Ayuda</span>
        <button onClick={() => setOpen(!open)} aria-label="Abrir menú" aria-expanded={open} className="rounded-lg border border-white/30 px-3 py-1 text-sm">
          {open ? 'Cerrar' : 'Menú'}
        </button>
      </header>
      <aside className={(open ? 'flex' : 'hidden') + ' flex-col bg-navy p-4 text-white md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0'}>
        <div className="mb-6 hidden text-xl font-bold md:block">Mesa de Ayuda</div>
        <nav className="flex-1 space-y-1" onClick={() => setOpen(false)}>
          {MENU[user.role].map(([to, label]) => <NavLink key={to} to={to} className={link}>{label}</NavLink>)}
        </nav>
        <div className="mt-6 border-t border-white/20 pt-4 text-sm">
          <div className="font-semibold">{user.name}</div>
          <div className="text-slate-300">{ROLE_LABEL[user.role]}{user.departmentName ? ' · ' + user.departmentName : ''}</div>
          <button onClick={logout} className="mt-3 w-full rounded-lg border border-white/30 px-3 py-2 hover:bg-white/10">Cerrar sesión</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-slate-100 p-4 sm:p-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
