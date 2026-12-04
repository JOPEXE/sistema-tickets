import Chat from '../components/Chat.jsx';
import { useAuth } from '../auth.jsx';

export default function Consulta() {
  const { user } = useAuth();
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Nueva consulta</h1>
      <Chat user={user} />
    </div>
  );
}
