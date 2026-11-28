import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';

const TASK_STATUSES = ['All', 'Pending', 'Planning', 'In Progress', 'Waiting Approval', 'Completed', 'Failed', 'Cancelled'];

export default function TasksView({ employees, notify, onRefreshDashboard }) {
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [filterStatus, setFilterStatus] = useState('All');
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState(null);
  const [viewTask, setViewTask] = useState(null);
  const [form, setForm] = useState({ title: '', description: '', project_id: '', assigned_employee_id: '', priority: 'Medium' });
  const [showCreate, setShowCreate] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const qs = filterStatus !== 'All' ? `?status=${encodeURIComponent(filterStatus)}` : '';
      const [tRes, pRes] = await Promise.all([apiFetch('/tasks' + qs), apiFetch('/projects')]);
      setTasks(tRes.data || []);
      setProjects(pRes.data || []);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [filterStatus]);

  async function handleExecute(task) {
    setRunningId(task.id);
    try {
      const res = await apiFetch(`/tasks/${task.id}/execute`, { method: 'POST' });
      notify(res.message || 'Task selesai!');
      await load();
      onRefreshDashboard();
    } catch (err) {
      notify(err.message, true);
      await load();
    } finally {
      setRunningId(null);
    }
  }

  async function handleCancel(task) {
    try {
      await apiFetch(`/tasks/${task.id}/cancel`, { method: 'POST' });
      notify('Task dibatalkan.');
      await load();
      onRefreshDashboard();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    try {
      await apiFetch('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          project_id: form.project_id ? Number(form.project_id) : null,
          assigned_employee_id: form.assigned_employee_id ? Number(form.assigned_employee_id) : null,
        }),
      });
      setShowCreate(false);
      setForm({ title: '', description: '', project_id: '', assigned_employee_id: '', priority: 'Medium' });
      notify('Task manual berhasil dibuat.');
      await load();
      onRefreshDashboard();
    } catch (err) {
      notify(err.message, true);
    }
  }

  const badgeClass = (s) => (s === 'Completed' ? 'ok' : s === 'Failed' || s === 'Cancelled' ? 'err' : s === 'In Progress' ? 'warn' : '');

  return (
    <div className="card">
      <div className="row" style={{ marginTop: 0, justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0 }}>Task Management</h2>
        <div className="row" style={{ marginTop: 0, flex: 'none' }}>
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={{ width: 160 }}>
            {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <button className="sm" onClick={() => setShowCreate(true)}>+ Task Manual</button>
        </div>
      </div>

      {loading ? (
        <p className="hint" style={{ marginTop: 12 }}>Memuat task...</p>
      ) : tasks.length === 0 ? (
        <p className="hint" style={{ marginTop: 12 }}>Belum ada task. Buat manual atau gunakan AI Manager di Dashboard.</p>
      ) : (
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table>
            <thead>
              <tr>
                <th>Task</th>
                <th>Proyek</th>
                <th>AI Employee</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <b>{t.title}</b>
                    <div className="hint">{(t.description || '').slice(0, 90)}</div>
                  </td>
                  <td>{t.project_name || '-'}</td>
                  <td>{t.employee_name ? `${t.employee_name} (${t.employee_role})` : 'Belum ditugaskan'}</td>
                  <td><span className={`badge ${badgeClass(t.status)}`}>{t.status}</span></td>
                  <td>
                    <div className="row" style={{ marginTop: 0 }}>
                      <button
                        className="sm"
                        disabled={runningId === t.id || t.status === 'Cancelled'}
                        onClick={() => handleExecute(t)}
                      >
                        {runningId === t.id ? 'Menjalankan...' : t.status === 'Failed' ? 'Retry' : 'Jalankan AI'}
                      </button>
                      <button className="ghost sm" onClick={() => setViewTask(t)}>Output</button>
                      {t.status !== 'Completed' && t.status !== 'Cancelled' && (
                        <button className="danger sm" onClick={() => handleCancel(t)}>Batal</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <div className="modal-backdrop" onClick={() => setShowCreate(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <h2>Buat Task Manual</h2>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Judul task"
              required
            />
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Instruksi detail untuk AI Employee"
              style={{ marginTop: 8 }}
            />
            <div className="row">
              <select value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}>
                <option value="">(Tanpa Proyek)</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select value={form.assigned_employee_id} onChange={(e) => setForm({ ...form, assigned_employee_id: e.target.value })} required>
                <option value="">Pilih AI Employee...</option>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.name} — {e.role_title}</option>)}
              </select>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <button type="button" className="ghost" onClick={() => setShowCreate(false)}>Batal</button>
              <button type="submit">Simpan Task</button>
            </div>
          </form>
        </div>
      )}

      {viewTask && (
        <div className="modal-backdrop" onClick={() => setViewTask(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0 }}>{viewTask.title}</h2>
              <button className="ghost sm" onClick={() => setViewTask(null)}>Tutup</button>
            </div>
            {viewTask.error_message && (
              <div className="badge err" style={{ display: 'block', marginTop: 10, padding: 8 }}>
                Error: {viewTask.error_message}
              </div>
            )}
            <pre className="code" style={{ marginTop: 12 }}>
              {viewTask.output_result || 'Belum ada output. Klik "Jalankan AI" untuk memproses task ini dengan Gemini.'}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
