import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api/client';

export default function ChatView({ employees, initialEmployeeId, onRefresh, notify }) {
  const [empId, setEmpId]       = useState(initialEmployeeId || employees[0]?.id || '');
  const [messages, setMessages] = useState([]);
  const [input, setInput]       = useState('');
  const [sending, setSending]   = useState(false);
  const [convId, setConvId]     = useState(null);
  const bottomRef               = useRef(null);

  const activeEmp = employees.find((e) => Number(e.id) === Number(empId));

  // Ketika ganti agent → load / buat percakapan aktif
  useEffect(() => {
    if (!empId) return;
    setMessages([]);
    setConvId(null);
    apiFetch(`/conversations?employee_id=${empId}`)
      .then((res) => {
        const list = res.data || [];
        if (list.length > 0) {
          setConvId(list[0].id);
        }
      })
      .catch(() => {});
  }, [empId]);

  // Load pesan ketika convId berubah
  useEffect(() => {
    if (!convId) return;
    apiFetch(`/conversations/${convId}/messages`)
      .then((res) => setMessages(res.data?.messages || []))
      .catch(() => {});
  }, [convId]);

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  async function handleSend(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setInput('');
    setSending(true);

    // Buat konversasi baru jika belum ada
    let cid = convId;
    if (!cid) {
      try {
        const created = await apiFetch('/conversations', {
          method: 'POST',
          body: JSON.stringify({ employee_id: Number(empId), title: text.slice(0, 60) }),
        });
        cid = created.data.id;
        setConvId(cid);
      } catch (err) {
        notify(err.message, true);
        setSending(false);
        return;
      }
    }

    setMessages((p) => [...p, { id: 'tmp-' + Date.now(), sender_type: 'user', content: text }]);

    try {
      const res = await apiFetch(`/conversations/${cid}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: text }),
      });
      setMessages((p) => [
        ...p.filter((m) => !String(m.id).startsWith('tmp-')),
        res.data.user_message,
        res.data.assistant_message,
      ]);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="chat-wrap">
      {/* Header bar */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px' }}>
        <select value={empId} onChange={(e) => setEmpId(Number(e.target.value))} style={{ flex: 1, maxWidth: 260 }}>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>{e.name} — {e.role_title}</option>
          ))}
        </select>
        <b style={{ flex: 1 }}>{activeEmp?.name || 'Chat AI'}</b>
        {convId && (
          <button className="ghost sm" onClick={() => { setConvId(null); setMessages([]); }}>+ Baru</button>
        )}
      </div>

      {/* Pesan */}
      <div className="chat-messages" style={{ flex: 1, minHeight: 320, maxHeight: 'calc(100vh - 300px)' }}>
        {messages.length === 0 && !sending && (
          <p className="hint" style={{ margin: 'auto', textAlign: 'center' }}>
            Mulai percakapan dengan {activeEmp?.name || 'AI'}.
          </p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.sender_type}`}>
            <div style={{ whiteSpace: 'pre-wrap' }}>{m.content}</div>
          </div>
        ))}
        {sending && <div className="msg assistant" style={{ opacity: 0.6 }}>⟳ Mengetik…</div>}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="card" style={{ display: 'flex', gap: 8, padding: '10px 14px' }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Pesan ke ${activeEmp?.name || 'AI'}…`}
          disabled={sending}
          style={{ flex: 1 }}
          autoFocus
        />
        <button type="submit" disabled={sending || !input.trim()} style={{ width: 'auto', whiteSpace: 'nowrap' }}>
          {sending ? '…' : 'Kirim'}
        </button>
      </form>
    </div>
  );
}
