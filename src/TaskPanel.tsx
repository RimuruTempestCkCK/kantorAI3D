import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from './api';
import type { Employee, Task } from './backendTypes';

const PRIORITY = ['Low', 'Medium', 'High', 'Critical'];
function badge(s: string) { return s === 'Completed' ? 'ok' : s === 'Failed' ? 'err' : (s === 'In Progress' || s === 'Planning' || s === 'Pending') ? 'warn' : ''; }
function fmt(v?: string | null) { if (!v) return '-'; const d = new Date(String(v).replace(' ', 'T')); return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('id-ID', { hour12: false }); }

export default function TaskPanel({ employees, tasks, onRefresh, notify, onClose }: {
  employees: Employee[]; tasks: Task[]; onRefresh: () => Promise<void> | void; notify: (m: string, err?: boolean) => void; onClose: () => void;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<Task | null>(null);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState({ title: '', description: '', assigned_employee_id: '', priority: 'Medium', input_data: '' });
  const activeEmployees = useMemo(() => employees.filter((e) => Number(e.is_active) !== 0), [employees]);
  const selected = useMemo(() => tasks.find((t) => Number(t.id) === Number(selectedId)) || null, [tasks, selectedId]);

  useEffect(() => {
    if (!tasks.length) { setSelectedId(null); setDetail(null); return; }
    if (!selectedId || !tasks.some((t) => Number(t.id) === Number(selectedId))) setSelectedId(Number(tasks[0].id));
  }, [tasks, selectedId]);



  async function loadDetail(id: number | null, silent = false) {
    if (!id) { setDetail(null); return; }
    try { const r = await apiFetch<Task>(`/tasks/${id}`); setDetail((r.data as Task) || null); }
    catch (e: any) { if (!silent) notify(e.message || 'Gagal memuat detail task', true); }
  }
  useEffect(() => { void loadDetail(selectedId); }, [selectedId]);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy((p) => ({ ...p, [key]: true }));
    try { await fn(); }
    catch (e: any) { notify(e.message || 'Aksi gagal', true); }
    finally {
      await onRefresh();
      if (selectedId) await loadDetail(selectedId, true);
      setBusy((p) => ({ ...p, [key]: false }));
    }
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = form.title.trim(); if (!title) return;
    await run('create', async () => {
      const r = await apiFetch<Task>('/tasks', { method: 'POST', body: JSON.stringify({
        title, description: form.description.trim() || undefined, assigned_employee_id: form.assigned_employee_id ? Number(form.assigned_employee_id) : undefined,
        priority: form.priority, input_data: form.input_data.trim() || undefined,
      }) });
      notify('Task dibuat.');
      setForm({ title: '', description: '', assigned_employee_id: '', priority: 'Medium', input_data: '' });
      const id = (r.data as any)?.id; if (id) setSelectedId(Number(id));
    });
  };

  const assign = (taskId: number, employeeId: string) => run(`assign-${taskId}`, async () => {
    await apiFetch(`/tasks/${taskId}/assign`, { method: 'POST', body: JSON.stringify({ assigned_employee_id: Number(employeeId) || 0 }) }); notify('Penugasan diperbarui.');
  });
  const execute = (task: Task) => run(`exec-${task.id}`, async () => {
    const r = await apiFetch<{ vscode_opened?: string[] }>(`/tasks/${task.id}/execute`, { method: 'POST' });
    const opened = (r.data as any)?.vscode_opened;
    const suffix = Array.isArray(opened) && opened.length ? ` · VS Code: ${opened.join(', ')}` : '';
    notify((r.message || 'Task dijalankan.') + suffix);
  });
  const openVsCode = (taskId: number, path: string) => run(`vscode-${taskId}-${path}`, async () => {
    const r = await apiFetch(`/tasks/${taskId}/open-vscode`, { method: 'POST', body: JSON.stringify({ path }) });
    notify(r.message || `Dibuka di VS Code: ${path}`);
  });
  const cancel = (task: Task) => { if (!confirm(`Batalkan task "${task.title}"?`)) return; return run(`cancel-${task.id}`, async () => { const r = await apiFetch(`/tasks/${task.id}/cancel`, { method: 'POST' }); notify(r.message || 'Task dibatalkan.'); }); };
  const shown = detail || selected;
  const shownOutput = detail?.output_result || shown?.output_result || '';
  const changedFiles = useMemo(() => {
    const idx = shownOutput.indexOf('## 📂 Ringkasan Perubahan File');
    if (idx === -1) return [];
    const section = shownOutput.slice(idx);
    const matches = Array.from(section.matchAll(/^- `([^`]+)`/gm)).map((m) => m[1]);
    return Array.from(new Set(matches));
  }, [shownOutput]);

  return (
    <div className="ko-task-overlay" role="dialog" aria-label="Task Management" onClick={onClose}>
      <div className="ko-task-panel" onClick={(e) => e.stopPropagation()}>
        <div className="ko-task-head"><h2>Task Management</h2><div className="ko-task-head-actions"><span>{tasks.length} task</span><button type="button" onClick={onClose}>Tutup</button></div></div>
        <div className="ko-task-grid">
          <form className="ko-task-form" onSubmit={create}>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Judul task" required />
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Deskripsi" rows={2} />
            <textarea value={form.input_data} onChange={(e) => setForm({ ...form, input_data: e.target.value })} placeholder="Input tambahan (opsional)" rows={2} />
            <div className="ko-task-row">
              <select value={form.assigned_employee_id} onChange={(e) => setForm({ ...form, assigned_employee_id: e.target.value })} aria-label="Pilih agent">
                <option value="">Pilih agent (opsional)</option>
                {activeEmployees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name} - {emp.role_title}</option>)}
              </select>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} aria-label="Prioritas">{PRIORITY.map((p) => <option key={p} value={p}>{p}</option>)}</select>
            </div>
            <button type="submit" disabled={!!busy.create || !form.title.trim()}>{busy.create ? 'Membuat...' : '+ Buat Task'}</button>
          </form>

          <div className="ko-task-list" aria-label="Daftar task">
            {tasks.map((t) => (
              <button key={t.id} type="button" className={`ko-task-item ${Number(selectedId) === Number(t.id) ? 'sel' : ''}`} onClick={() => setSelectedId(Number(t.id))}>
                <div className="ko-task-item-top"><b>{t.title}</b><span className={`ko-badge ${badge(t.status)}`}>{t.status}</span></div>
                <div className="ko-task-item-sub">{t.employee_name || 'Belum ditugaskan'}{t.priority ? ` · ${t.priority}` : ''}</div>
              </button>
            ))}
            {!tasks.length && <div className="ko-task-empty">Belum ada task.</div>}
          </div>

          <div className="ko-task-detail">
            {!shown ? <div className="ko-task-empty">Pilih task untuk melihat detail.</div> : <>
              <div className="ko-task-item-top"><b>{shown.title}</b><span className={`ko-badge ${badge(shown.status)}`}>{shown.status}</span></div>
              <div className="ko-task-item-sub">ID #{shown.id}{shown.project_name ? ` · ${shown.project_name}` : ''}</div>
              <select value={shown.assigned_employee_id || ''} onChange={(e) => assign(Number(shown.id), e.target.value)} disabled={!!busy[`assign-${shown.id}`] || shown.status === 'In Progress'} aria-label="Tugaskan agent">
                <option value="">Belum ditugaskan</option>
                {activeEmployees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name} - {emp.role_title}</option>)}
              </select>
              <div className="ko-task-row">
                <button type="button" onClick={() => execute(shown)} disabled={!!busy[`exec-${shown.id}`] || shown.status === 'In Progress' || shown.status === 'Cancelled' || !shown.assigned_employee_id}>{busy[`exec-${shown.id}`] ? 'Menjalankan...' : 'Run Task'}</button>
                <button type="button" className="danger" onClick={() => cancel(shown)} disabled={!!busy[`cancel-${shown.id}`] || shown.status === 'Completed' || shown.status === 'Cancelled'}>{busy[`cancel-${shown.id}`] ? 'Membatalkan...' : 'Cancel'}</button>
              </div>
              <div className="ko-task-meta"><div><span>Mulai:</span> {fmt(shown.started_at)}</div><div><span>Selesai:</span> {fmt(shown.completed_at)}</div></div>
              {shown.description && <div className="ko-task-box"><div className="ko-task-label">Deskripsi</div>{shown.description}</div>}
              {shown.input_data && <div className="ko-task-box"><div className="ko-task-label">Input</div>{shown.input_data}</div>}
              {shown.error_message && <div className="ko-task-box err"><div className="ko-task-label">Error</div><pre>{shown.error_message}</pre></div>}
              {changedFiles.length > 0 && (
                <div className="ko-task-box">
                  <div className="ko-task-label">File Berubah (Buka di VS Code)</div>
                  <div className="ko-task-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                    {changedFiles.map((fp) => (
                      <button key={fp} type="button" onClick={() => openVsCode(Number(shown.id), fp)} disabled={!!busy[`vscode-${shown.id}-${fp}`]}>
                        {busy[`vscode-${shown.id}-${fp}`] ? 'Membuka...' : `VS Code: ${fp}`}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {shownOutput && <div className="ko-task-box"><div className="ko-task-label">Output</div><pre>{shownOutput}</pre></div>}
            </>}
          </div>
        </div>
      </div>
    </div>
  );
}
