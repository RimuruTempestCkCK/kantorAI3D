import React, { useState, useRef, useEffect, useCallback } from 'react';
import { apiFetch } from '../api/client';
import IsometricOffice from './IsometricOffice';
import ModelSelector, { useGeminiModels } from './ModelSelector';

const STATUS_LABEL = {
  working: ['Bekerja', '#3ddc97'],
  idle:    ['Siap',    '#f5b94a'],
  waiting: ['Menunggu','#f5b94a'],
  resting: ['Istirahat','#8892c9'],
  error:   ['Error',   '#ff6b6b'],
};

/* Typewriter hook — streams text character by character after full text arrives */
function useTypewriter(text, speed = 18) {
  const [displayed, setDisplayed] = useState('');
  const [done, setDone] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!text) return;
    setDisplayed('');
    setDone(false);
    let i = 0;
    ref.current = setInterval(() => {
      i++;
      setDisplayed(text.slice(0, i));
      if (i >= text.length) {
        clearInterval(ref.current);
        setDone(true);
      }
    }, speed);
    return () => clearInterval(ref.current);
  }, [text, speed]);

  return { displayed, done };
}

/* Individual message card — typing dots → typewriter text reveal */
function MsgCard({ msg }) {
  const { displayed, done } = useTypewriter(
    msg.status === 'done' ? msg.text : '',
    14
  );

  return (
    <div
      className={`msg-card msg-appear ${msg.isBoss ? 'boss' : ''} ${msg.isError ? 'error' : ''} ${msg.status === 'thinking' ? 'thinking' : ''}`}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          {!msg.isBoss && (
            <span
              className="dot"
              style={{
                background:
                  msg.status === 'thinking' ? '#3ddc97'
                  : msg.isError ? '#ff6b6b'
                  : '#f5b94a',
              }}
            />
          )}
          <b style={{ fontSize: 13 }}>{msg.sender}</b>
          <small style={{ color: 'var(--mut)', fontSize: 11 }}>({msg.role})</small>
        </div>
        {msg.latency_ms > 0 && (
          <span className="chip" style={{ fontSize: 10, padding: '1px 7px' }}>
            {(msg.latency_ms / 1000).toFixed(1)}s
          </span>
        )}
      </div>

      {/* Content area */}
      {msg.isBoss && (
        <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.55 }}>
          {msg.text}
        </div>
      )}
      {!msg.isBoss && msg.status === 'thinking' && (
        <div className="typing-dots" aria-label="Sedang mengetik">
          <span /><span /><span />
        </div>
      )}
      {!msg.isBoss && msg.status === 'error' && (
        <div style={{ color: 'var(--err)', fontSize: 12 }}>{msg.text}</div>
      )}
      {!msg.isBoss && msg.status === 'done' && (
        <div
          style={{ whiteSpace: 'pre-wrap', fontSize: 12.5, lineHeight: 1.55 }}
          className={done ? '' : 'typewriter-cursor'}
        >
          {displayed}
        </div>
      )}
    </div>
  );
}

export default function OfficeDashboard({ employees, onRefresh, onOpenChat, notify }) {
  const [selectedId, setSelectedId] = useState(employees[0]?.id || null);
  const [instruction, setInstruction] = useState('');
  const [replyText, setReplyText]     = useState('');
  const [running, setRunning]         = useState(false);
  const [bubbles, setBubbles]         = useState({});
  const [agentMoves, setAgentMoves]   = useState({});
  const [thread, setThread]           = useState([]);
  const [topic, setTopic]             = useState('');
  const [newName, setNewName]         = useState('');
  const [newRole, setNewRole]         = useState('');
  const [adding, setAdding]           = useState(false);
  const [newSkill, setNewSkill]       = useState('');
  const { models: availableModels }   = useGeminiModels();

  const threadRef = useRef(null);
  const selected = employees.find((e) => e.id === selectedId) || null;

  /* Auto-scroll to bottom whenever thread changes */
  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [thread]);

  function showBubble(empId, text, ms = 5500) {
    setBubbles((p) => ({ ...p, [empId]: text }));
    setTimeout(() => {
      setBubbles((p) => { const c = { ...p }; if (c[empId] === text) delete c[empId]; return c; });
    }, ms);
  }

  /* Run natural turn-based discussion where each agent reacts to teammates & chooses its own movement */
  const runDiscussionRound = useCallback(async (activeTopic, initialHistory, mode, speakerIds = null, autoRoundsLeft = 1) => {
    const activeAgents = employees.filter((e) => Number(e.is_active) !== 0);
    if (!activeAgents.length) { notify('Tidak ada anggota tim yang aktif.', true); return; }

    const speakers = Array.isArray(speakerIds) && speakerIds.length > 0
      ? activeAgents.filter((e) => speakerIds.includes(e.id))
      : activeAgents;
    if (!speakers.length) return;

    setRunning(true);
    let workingThread = [...initialHistory];
    const requestedNextIds = new Set();
    let anyNeedsPeer = false;

    for (const emp of speakers) {
      const msgId = `msg-${emp.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const placeholder = {
        id:          msgId,
        employee_id: emp.id,
        sender:      emp.name,
        role:        emp.role_title,
        status:      'thinking',
        text:        '',
        isBoss:      false,
        isError:     false,
        latency_ms:  0,
      };
      setThread((prev) => [...prev, placeholder]);

      try {
        const res = await apiFetch(`/employees/${emp.id}/think`, {
          method: 'POST',
          body: JSON.stringify({ instruction: activeTopic, mode, history: workingThread }),
        });
        const data = res.data || {};
        const text = data.output || '';
        const bubbleText = data.bubble || (text.slice(0, 45) + (text.length > 45 ? '...' : ''));

        if (bubbleText) {
          showBubble(emp.id, bubbleText, 7500);
        }

        if (data.action && data.action !== 'stay') {
          setAgentMoves((prev) => ({
            ...prev,
            [emp.id]: {
              action: data.action,
              targetId: data.target_employee_id || null,
              ts: Date.now(),
            },
          }));
        }

        if (data.need_peer_reply) anyNeedsPeer = true;
        if (data.next_speaker_id) requestedNextIds.add(Number(data.next_speaker_id));

        const doneMsg = { ...placeholder, status: 'done', text, latency_ms: data.latency_ms || 0 };
        workingThread = [...workingThread, doneMsg];
        setThread((prev) => prev.map((m) => (m.id === msgId ? doneMsg : m)));
      } catch (err) {
        showBubble(emp.id, 'Gagal merespons', 4000);
        setThread((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? { ...m, status: 'error', text: err.message || 'Gagal', isError: true }
              : m
          )
        );
      }
    }

    // Autonomous peer-to-peer follow-up if agents want to discuss & decide among themselves
    if (autoRoundsLeft > 0 && (anyNeedsPeer || requestedNextIds.size > 0)) {
      const nextSpeakers = requestedNextIds.size > 0
        ? Array.from(requestedNextIds)
        : activeAgents.slice(0, Math.min(3, activeAgents.length)).map((e) => e.id);
      await runDiscussionRound(activeTopic, workingThread, 'peer_discuss', nextSpeakers, autoRoundsLeft - 1);
      return;
    }

    setRunning(false);
    await onRefresh();
  }, [employees, notify, onRefresh]);

  async function handleStartTopic() {
    const text = instruction.trim();
    if (!text) return;
    const bossMsg = {
      id: `boss-${Date.now()}`, sender: 'Bos (Anda)', role: 'Owner',
      text, status: 'done', isBoss: true, isError: false, latency_ms: 0,
    };
    const newThread = [bossMsg];
    setTopic(text);
    setInstruction('');
    setThread(newThread);
    await runDiscussionRound(text, newThread, 'initial', null, 1);
  }

  async function handleBossReply() {
    const text = replyText.trim();
    if (!text || !topic) return;
    const bossMsg = {
      id: `boss-${Date.now()}`, sender: 'Bos (Anda)', role: 'Owner',
      text, status: 'done', isBoss: true, isError: false, latency_ms: 0,
    };
    const nextThread = [...thread, bossMsg];
    setThread(nextThread);
    setReplyText('');
    await runDiscussionRound(topic, nextThread, 'reply', null, 1);
  }

  async function handlePeerFollowUp() {
    if (!topic || !thread.length) return;
    await runDiscussionRound(topic, thread, 'peer_discuss', null, 0);
  }

  async function handleUpdateEmployee(field, value) {
    if (!selected) return;
    try {
      await apiFetch(`/employees/${selected.id}`, { method: 'PUT', body: JSON.stringify({ [field]: value }) });
      notify(`${selected.name} diperbarui.`);
      await onRefresh();
    } catch (err) { notify(err.message, true); }
  }

  async function handleAddEmployee() {
    if (!newName.trim()) return;
    setAdding(true);
    try {
      await apiFetch('/employees', { method: 'POST', body: JSON.stringify({ name: newName.trim(), role_title: newRole.trim() || 'AI Specialist' }) });
      setNewName(''); setNewRole('');
      notify('Anggota tim baru bergabung!');
      await onRefresh();
    } catch (err) { notify(err.message, true); }
    finally { setAdding(false); }
  }

  async function handleDeleteEmployee() {
    if (!selected || Number(selected.is_manager) === 1) return;
    if (!window.confirm(`Hapus ${selected.name}?`)) return;
    try {
      await apiFetch(`/employees/${selected.id}`, { method: 'DELETE' });
      setSelectedId(null); notify(`${selected.name} dihapus.`); await onRefresh();
    } catch (err) { notify(err.message, true); }
  }

  async function handleAddSkill() {
    const skill = newSkill.trim();
    if (!skill || !selected) return;
    const current = Array.isArray(selected.skills) ? selected.skills : [];
    if (current.includes(skill)) { setNewSkill(''); return; }
    const updated = [...current, skill];
    try {
      await apiFetch(`/employees/${selected.id}`, { method: 'PUT', body: JSON.stringify({ skills: updated }) });
      setNewSkill('');
      notify(`Skill "${skill}" ditambahkan ke ${selected.name}.`);
      await onRefresh();
    } catch (err) { notify(err.message, true); }
  }

  async function handleRemoveSkill(skill) {
    if (!selected) return;
    const updated = (Array.isArray(selected.skills) ? selected.skills : []).filter((s) => s !== skill);
    try {
      await apiFetch(`/employees/${selected.id}`, { method: 'PUT', body: JSON.stringify({ skills: updated }) });
      notify(`Skill "${skill}" dihapus.`);
      await onRefresh();
    } catch (err) { notify(err.message, true); }
  }

  const thinkingIds = new Set(thread.filter((m) => m.status === 'thinking').map((m) => m.employee_id));
  const liveEmployees = employees.map((emp) =>
    thinkingIds.has(emp.id) ? { ...emp, status: 'working', current_task_label: 'Berdiskusi...' } : emp
  );

  const workingCount = liveEmployees.filter((e) => e.status === 'working').length;
  const doneCount    = thread.filter((m) => !m.isBoss && m.status === 'done').length;
  const errorCount   = thread.filter((m) => m.isError).length;
  const boardNotes   = topic ? [topic.slice(0, 42)] : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="app">
        {/* Left — Map + Thread */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <IsometricOffice
            employees={liveEmployees}
            selectedId={selectedId}
            onSelect={(id) => {
              setSelectedId(id);
              const emp = liveEmployees.find((x) => x.id === id);
              if (emp) showBubble(id, emp.current_task_label || 'Siap berdiskusi!', 3500);
            }}
            bubbles={bubbles}
            boardNotes={boardNotes}
            isDiscussing={running}
            agentMoves={agentMoves}
          />

          {/* Discussion thread */}
          <div className="card">
            <div className="row" style={{ marginTop: 0, justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0 }}>
                💬 Diskusi Tim {topic ? `— "${topic}"` : 'AI'}
              </h3>
              {thread.length > 0 && (
                <button className="ghost sm" onClick={handlePeerFollowUp} disabled={running}>
                  {running ? 'Tim Sedang Bicara...' : '↺ Lanjutkan Diskusi'}
                </button>
              )}
            </div>

            {thread.length === 0 ? (
              <p className="hint" style={{ marginTop: 8 }}>
                Ketik instruksi singkat di kanan lalu klik <b>▶ Mulai Diskusi Tim</b>. Setiap anggota tim langsung merespons secara real-time, satu per satu.
              </p>
            ) : (
              <>
                <div className="thread-container" ref={threadRef} style={{ marginTop: 10 }}>
                  {thread.map((m) => <MsgCard key={m.id} msg={m} />)}
                </div>

                {/* Boss reply bar */}
                <div className="row" style={{ marginTop: 10 }}>
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !running && replyText.trim()) handleBossReply(); }}
                    placeholder="Jawab pertanyaan tim atau beri arahan tambahan..."
                  />
                  <button onClick={handleBossReply} disabled={running || !replyText.trim()} style={{ width: 'auto', whiteSpace: 'nowrap' }}>
                    Kirim ke Tim
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Sidebar */}
        <aside>
          <div className="card">
            <h3>Status Kantor</h3>
            <div className="stats">
              <div className="stat">
                <b style={{ color: workingCount ? 'var(--ok)' : 'var(--tx)' }}>{workingCount}</b>
                <span>Berdiskusi</span>
              </div>
              <div className="stat"><b>{doneCount}</b><span>Tanggapan</span></div>
              <div className="stat">
                <b style={{ color: errorCount ? 'var(--err)' : 'var(--tx)' }}>{errorCount}</b>
                <span>Gagal</span>
              </div>
            </div>
          </div>

          <div className="card">
            <h3>Instruksi Singkat Bos</h3>
            <textarea
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey && !running && instruction.trim()) handleStartTopic(); }}
              placeholder="Contoh: Kita mau bikin aplikasi kasir UMKM, menurut kalian butuh apa saja?"
            />
            <div className="row">
              <button onClick={handleStartTopic} disabled={running || !instruction.trim()}>
                {running ? `Tim Berdiskusi (${workingCount})...` : '▶ Mulai Diskusi Tim'}
              </button>
            </div>
            <p className="hint" style={{ marginTop: 6 }}>Ctrl+Enter untuk kirim cepat</p>
          </div>

          <div className="card">
            <h3>Tim ({liveEmployees.length})</h3>
            <div className="list">
              {liveEmployees.map((a) => {
                const st = STATUS_LABEL[a.status] || STATUS_LABEL.idle;
                return (
                  <button key={a.id} className={`item ${selectedId === a.id ? 'sel' : ''}`} onClick={() => setSelectedId(a.id)}>
                    <span className="dot" style={{ background: st[1] }} />
                    <span>{a.name}</span>
                    <span className="chip">{a.role_title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card">
            {!selected ? (
              <><h3>Detail Agent</h3><p className="hint">Klik agent di peta atau daftar tim.</p></>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h3 style={{ margin: 0 }}>{selected.name}</h3>
                  <button className="sm" onClick={() => onOpenChat(selected.id)}>Chat →</button>
                </div>
                <input value={selected.role_title} onChange={(e) => handleUpdateEmployee('role_title', e.target.value)} aria-label="Peran" />
                <div className="row">
                  <select value={selected.status} onChange={(e) => handleUpdateEmployee('status', e.target.value)}>
                    {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
                  </select>
                  <ModelSelector
                    value={selected.gemini_model}
                    models={availableModels}
                    onChange={(val) => handleUpdateEmployee('gemini_model', val)}
                    ariaLabel="Model Gemini Agent"
                  />
                </div>
                {Number(selected.is_manager) !== 1 && (
                  <div className="row">
                    <button className="danger" onClick={handleDeleteEmployee}>Hapus Agent</button>
                  </div>
                )}

                {/* ── Skills Panel ── */}
                <div style={{ marginTop: 10 }}>
                  <h3 style={{ marginBottom: 6 }}>Keahlian (Skills)</h3>
                  <p className="hint" style={{ marginTop: 0, marginBottom: 6 }}>
                    Skill ini diinjeksi ke system prompt Gemini — agent akan menggunakannya sebagai sudut pandang utama saat menjawab & mengerjakan task.
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
                    {(Array.isArray(selected.skills) ? selected.skills : []).map((skill) => (
                      <span
                        key={skill}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          background: 'var(--panel2)', border: '1px solid var(--line)',
                          borderRadius: 20, padding: '3px 10px', fontSize: 11,
                        }}
                      >
                        {skill}
                        <button
                          onClick={() => handleRemoveSkill(skill)}
                          style={{
                            background: 'none', border: 'none', color: 'var(--err)',
                            cursor: 'pointer', padding: '0 2px', fontSize: 13, lineHeight: 1,
                          }}
                          title={`Hapus skill ${skill}`}
                        >×</button>
                      </span>
                    ))}
                    {(Array.isArray(selected.skills) ? selected.skills : []).length === 0 && (
                      <span className="hint">Belum ada skill — tambahkan di bawah.</span>
                    )}
                  </div>
                  <div className="row" style={{ marginTop: 0 }}>
                    <input
                      value={newSkill}
                      onChange={(e) => setNewSkill(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && newSkill.trim()) handleAddSkill(); }}
                      placeholder="Contoh: React, PHP 8, Figma..."
                      style={{ flex: 1 }}
                    />
                    <button
                      className="ghost"
                      onClick={handleAddSkill}
                      disabled={!newSkill.trim()}
                      style={{ width: 'auto', whiteSpace: 'nowrap' }}
                    >+ Tambah</button>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="card">
            <h3>Tambah Anggota Tim</h3>
            <div className="row" style={{ marginTop: 0 }}>
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nama" />
              <input value={newRole} onChange={(e) => setNewRole(e.target.value)} placeholder="Peran" />
            </div>
            <div className="row">
              <button className="ghost" onClick={handleAddEmployee} disabled={adding || !newName.trim()}>
                {adding ? 'Menambahkan...' : '+ Tambah ke Meja Kosong'}
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
