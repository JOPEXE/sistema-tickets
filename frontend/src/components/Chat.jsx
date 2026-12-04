import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';

// TODO etapa 2: el asistente se reescribe (categorías, guía paso a paso, PDF, temas críticos)
const answerText = t => t.answerType === 'guia' ? t.answer + '\n' + t.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')
  : t.answerType === 'pdf' ? t.answer + ' (PDF: ' + t.pdfUrl + ')' : t.answer;

export default function Chat({ user }) {
  const navigate = useNavigate();
  const [catalog, setCatalog] = useState([]);
  const [msgs, setMsgs] = useState([]);
  const [stage, setStage] = useState('dept'); // dept | topic | resolved | ticket | end
  const [dept, setDept] = useState(null);
  const [topic, setTopic] = useState(null);
  const [desc, setDesc] = useState('');
  const [err, setErr] = useState('');
  const end = useRef(null);
  const say = (from, text) => setMsgs(m => [...m, { from, text }]);

  const start = () => {
    setMsgs([{ from: 'bot', text: `Hola ${user.name}. ¿En qué área necesitas ayuda?` }]);
    setStage('dept'); setDept(null); setTopic(null); setDesc(''); setErr('');
  };
  useEffect(() => { api('/catalog').then(setCatalog).catch(e => setErr(e.message)); start(); }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, stage]);

  const pickDept = d => { setDept(d); say('me', d.name); say('bot', `Elegiste ${d.name}. ¿Qué necesitas?`); setStage('topic'); };
  const pickTopic = t => { setTopic(t); say('me', t.title); say('bot', answerText(t)); say('bot', '¿Esto resolvió tu problema?'); setStage('resolved'); };
  const solved = async () => {
    try {
      await api('/interactions/resolved', { method: 'POST', body: { topicId: topic.id } });
      say('me', 'Sí, resuelto'); say('bot', '¡Perfecto! Registramos tu consulta como resuelta.'); setStage('end');
    } catch (e) { setErr(e.message); }
  };
  const notSolved = () => { say('me', 'No, necesito ayuda'); say('bot', 'Crearemos un ticket para el servicio técnico. Cuéntanos qué sucede .'); setStage('ticket'); };
  const createTicket = async () => {
    try {
      const t = await api('/tickets', { method: 'POST', body: { topicId: topic.id, description: desc } });
      say('me', desc || '(sin descripción)');
      say('bot', `Listo. Creamos el ticket ${t.code} (${t.topic}).`);
      setStage('end');
    } catch (e) { setErr(e.message); }
  };

  const Opt = ({ children, onClick, cls = 'btn' }) => <button className={cls + ' text-left'} onClick={onClick}>{children}</button>;
  return (
    <div className="card">
      <div className="flex max-h-[50vh] min-h-[16rem] flex-col gap-2 overflow-y-auto">
        {msgs.map((m, i) => (
          <div key={i} className={'max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 ' + (m.from === 'me' ? 'self-end bg-teal text-white' : 'bg-mist')}>{m.text}</div>
        ))}
        <div ref={end} />
      </div>
      {err && <p role="alert" className="mt-3 text-sm text-coral">{err}</p>}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
        {stage === 'dept' && catalog.map(d => <Opt key={d.id} onClick={() => pickDept(d)}>{d.icon} {d.name}</Opt>)}
        {stage === 'topic' && <>{dept.categories.flatMap(c => c.topics).map(t => <Opt key={t.id} onClick={() => pickTopic(t)}>{t.title}</Opt>)}<Opt cls="btn-sec" onClick={start}>← Volver al inicio</Opt></>}
        {stage === 'resolved' && <><Opt onClick={solved}>✅ Sí, resuelto</Opt><Opt cls="btn bg-coral" onClick={notSolved}>❌ No, necesito ayuda</Opt></>}
        {stage === 'ticket' && (
          <div className="w-full space-y-2">
            <textarea className="input" rows={3} value={desc} onChange={e => setDesc(e.target.value)} maxLength={1000} placeholder="Describe brevemente el problema" aria-label="Descripción del problema" />
            <div className="flex gap-2"><button className="btn bg-coral" disabled={!desc.trim()} onClick={createTicket}>Crear ticket</button><button className="btn-sec" onClick={start}>Cancelar</button></div>
          </div>
        )}
        {stage === 'end' && <><Opt onClick={start}>Nueva consulta</Opt><Opt cls="btn-sec" onClick={() => navigate('/mis-tickets')}>Ver mis tickets</Opt></>}
      </div>
    </div>
  );
}
