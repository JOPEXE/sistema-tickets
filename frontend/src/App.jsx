import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, HOME, useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Consulta from './pages/Consulta.jsx';
import Placeholder from './pages/Placeholder.jsx';

// Protege una ruta por rol; si no corresponde, redirige al inicio del rol (o al login)
function Guard({ roles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={HOME[user.role]} replace />;
  return children;
}

function Root() {
  const { user } = useAuth();
  return <Navigate to={user ? HOME[user.role] : '/login'} replace />;
}

const page = (roles, el) => <Guard roles={roles}><Layout>{el}</Layout></Guard>;

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/consulta" element={page(['solicitante'], <Consulta />)} />
        <Route path="/mis-tickets" element={page(['solicitante', 'agente'], <Placeholder title="Mis tickets" />)} />
        <Route path="/admin/tickets" element={page(['administrador'], <Placeholder title="Tickets" />)} />
        <Route path="/admin/indicadores" element={page(['administrador'], <Placeholder title="Indicadores" />)} />
        <Route path="*" element={<Root />} />
      </Routes>
    </AuthProvider>
  );
}
