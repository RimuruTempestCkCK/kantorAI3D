import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import ModelSelector, { useGeminiModels } from './ModelSelector';

export default function ChatView({ employees, initialEmployeeId, onRefresh, notify }) {
  const [employeeId, setEmployeeId] = useState(initialEmployeeId || employees[0]?.id || '');
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [updatingModel, setUpdatingModel] = useState(false);
  const { models: availableModels } = useGeminiModels();

  useEffect(() => {
    if (initialEmployeeId) setEmployeeId(initialEmployeeId);
  }, [initialEmployeeId]);

  async function loadConversations(empId = employeeId) {
    if (!empId) return;
    try {
      const res = await apiFetch(`/conversations?employee_id=${empId}`);
      const list = res.data || [];
      setConversations(list);
      if (list.length > 0 && !list.some((c) => c.id === activeConvId)) {
        setActiveConvId(list[0].id);
      } else if (list.length === 0) {
        setActiveConvId(null);
        setMessages([]);
      }
    } catch (err) {
      notify(err.message, true);
    }
  }

  useEffect(() => {
    loadConversations(employeeId);
  }, [employeeId]);

  useEffect(() => {
    if (!activeConvId) return;
    apiFetch(`/conversations/${activeConvId}/messages`)
      .then((res) => setMessages(res.data?.messages || []))
      .catch((err) => notify(err.message, true));
  }, [activeConvId]);

  async function handleNewConversation() {
    if (!employeeId) return;
    try {
      const res = await apiFetch('/conversations', {
        method: 'POST',
        body: JSON.stringify({ employee_id: Number(employeeId), title: 'Percakapan Baru' }),
      });
      await loadConversations(employeeId);
      setActiveConvId(res.data.id);
      setMessages([]);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleRename(conv) {
    const next = window.prompt('Judul percakapan baru:', conv.title);
    if (!next || !next.trim()) return;
    try {
      await apiFetch(`/conversations/${conv.id}`, {
        method: 'PUT',
        body: JSON.stringify({ title: next.trim() }),
      });
      await loadConversations(employeeId);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleDelete(convId) {
    if (!window.confirm('Hapus percakapan ini?')) return;
    try {
      await apiFetch(`/conversations/${convId}`, { method: 'DELETE' });
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
      await loadConversations(employeeId);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleSend(e) {
    e.preventDefault();
    if (!input.trim() || sending) return;

    let convId = activeConvId;
    if (!convId) {
      const created = await apiFetch('/conversations', {
        method: 'POST',
        body: JSON.stringify({ employee_id: Number(employeeId), title: input.trim().slice(0, 60) }),
      });
      convId = created.data.id;
      setActiveConvId(convId);
    }

    const text = input.trim();
    setInput('');
    setSending(true);
    setMessages((prev) => [...prev, { id: 'tmp-' + Date.now(), sender_type: 'user', content: text }]);

    try {
      const res = await apiFetch(`/conversations/${convId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: text }),
      });
      setMessages((prev) => [
        ...prev.filter((m) => !String(m.id).startsWith('tmp-')),
        res.data.user_message,
        res.data.assistant_message,
      ]);
      await loadConversations(employeeId);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setSending(false);
    }
  }

  const activeEmp = employees.find((e) => Number(e.id) === Number(employeeId));

  return (
    <div className="card">
      <div className="chat-layout">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h3>Pilih AI Agent</h3>
          <select value={employeeId} onChange={(e) => setEmployeeId(Number(e.target.value))}>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} — {e.role_title}
              </option>
            ))}
          </select>
          <button className="sm" onClick={handleNewConversation}>+ Percakapan Baru</button>
          <h3>Riwayat ({conversations.length})</h3>
          <div className="list" style={{ maxHeight: 360 }}>
            {conversations.map((c) => (
              <div key={c.id} className={`item ${activeConvId === c.id ? 'sel' : ''}`} style={{ justifyContent: 'space-between' }}>
                <span
                  style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  onClick={() => setActiveConvId(c.id)}
                >
                  {c.title}
                </span>
                <button className="ghost sm" style={{ padding: '2px 6px' }} onClick={() => handleRename(c)}>✎</button>
                <button className="danger sm" style={{ padding: '2px 6px' }} onClick={() => handleDelete(c.id)}>✕</button>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <b>{activeEmp?.name || 'AI Chat'}</b>
              <div className="hint">{activeEmp?.description}</div>
            </div>
            {activeEmp && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <ModelSelector
                  value={activeEmp.gemini_model}
                  models={availableModels}
                  compact
                  disabled={updatingModel}
                  ariaLabel="Ganti Model AI Chat"
                  onChange={async (newModel) => {
                    setUpdatingModel(true);
                    try {
                      await apiFetch(`/employees/${activeEmp.id}`, {
                        method: 'PUT',
                        body: JSON.stringify({ gemini_model: newModel }),
                      });
                      notify(`Model ${activeEmp.name} diubah ke ${newModel}.`);
                      if (onRefresh) await onRefresh();
                    } catch (err) {
                      notify(err.message, true);
                    } finally {
                      setUpdatingModel(false);
                    }
                  }}
                />
              </div>
            )}
          </div>

          <div className="chat-messages">
            {messages.length === 0 ? (
              <p className="hint">Mulai percakapan dengan {activeEmp?.name || 'AI Employee'}.</p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`msg ${m.sender_type}`}>
                  <div>{m.content}</div>
                  {m.sender_type === 'assistant' && (
                    <div style={{ marginTop: 6, textAlign: 'right' }}>
                      <button
                        className="ghost sm"
                        style={{ padding: '2px 8px', fontSize: 11 }}
                        onClick={() => {
                          navigator.clipboard?.writeText(m.content);
                          notify('Respons disalin.');
                        }}
                      >
                        Salin
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
            {sending && <div className="msg assistant">Sedang berpikir (Gemini)...</div>}
          </div>

          <form onSubmit={handleSend} className="row" style={{ marginTop: 0 }}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Kirim pesan ke ${activeEmp?.name || 'AI'}...`}
              disabled={sending}
            />
            <button type="submit" className="auto" disabled={sending || !input.trim()}>
              {sending ? 'Mengirim...' : 'Kirim'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
