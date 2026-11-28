import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';

const PROJECT_STATUSES = ['Planning', 'In Progress', 'On Hold', 'Completed', 'Cancelled'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

export default function ProjectsView({ employees, notify, onRefreshDashboard }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('All');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', status: 'Planning', priority: 'Medium', due_date: '', member_ids: [] });
  const [evaluating, setEvaluating] = useState(false);
  const [reportText, setReportText] = useState('');

  async function loadProjects() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filterStatus !== 'All') qs.set('status', filterStatus);
      if (search.trim()) qs.set('q', search.trim());
      const res = await apiFetch('/projects?' + qs.toString());
      setProjects(res.data || []);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProjects();
  }, [filterStatus]);

  async function openDetail(id) {
    try {
      const res = await apiFetch(`/projects/${id}`);
      setSelected(res.data);
      setReportText('');
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    try {
      if (form.id) {
        await apiFetch(`/projects/${form.id}`, { method: 'PUT', body: JSON.stringify(form) });
        notify('Proyek diperbarui.');
      } else {
        await apiFetch('/projects', { method: 'POST', body: JSON.stringify(form) });
        notify('Proyek baru dibuat.');
      }
      setShowForm(false);
      setForm({ name: '', description: '', status: 'Planning', priority: 'Medium', due_date: '', member_ids: [] });
      await loadProjects();
      onRefreshDashboard();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleRequestDelete(proj) {
    if (!window.confirm(`Ajukan penghapusan proyek "${proj.name}" ke Approval System?`)) return;
    try {
      await apiFetch('/approvals', {
        method: 'POST',
        body: JSON.stringify({
          action_type: 'delete_project',
          target_type: 'project',
          target_id: String(proj.id),
          project_id: proj.id,
          title: `Hapus Proyek: ${proj.name}`,
          description: 'Permintaan penghapusan proyek melalui sistem approval.',
        }),
      });
      notify('Permintaan approval penghapusan dikirim ke menu Approvals.');
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleEvaluate(projId) {
    setEvaluating(true);
    try {
      const res = await apiFetch(`/manager/projects/${projId}/evaluate`, { method: 'POST' });
      setReportText(res.data.report);
      notify('Laporan akhir AI Manager selesai & disimpan ke Workspace.');
    } catch (err) {
      notify(err.message, true);
    } finally {
      setEvaluating(false);
    }
  }

  function toggleMember(eid) {
    setForm((prev) => {
      const exists = prev.member_ids.includes(eid);
      return {
        ...prev,
        member_ids: exists ? prev.member_ids.filter((x) => x !== eid) : [...prev.member_ids, eid],
      };
    });
  }

  return (
    <div className="card">
      <div className="row" style={{ marginTop: 0, justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0 }}>Manajemen Proyek</h2>
        <div className="row" style={{ marginTop: 0, flex: 'none' }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadProjects()}
            placeholder="Cari proyek..."
            style={{ width: 180 }}
          />
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={{ width: 140 }}>
            <option value="All">Semua Status</option>
            {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <button
            className="sm"
            onClick={() => {
              setForm({ name: '', description: '', status: 'Planning', priority: 'Medium', due_date: '', member_ids: [] });
              setShowForm(true);
            }}
          >
            + Proyek Baru
          </button>
        </div>
      </div>

      {loading ? (
        <p className="hint" style={{ marginTop: 12 }}>Memuat proyek...</p>
      ) : projects.length === 0 ? (
        <p className="hint" style={{ marginTop: 12 }}>Belum ada proyek.</p>
      ) : (
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table>
            <thead>
              <tr>
                <th>Proyek</th>
                <th>Status</th>
                <th>Prioritas</th>
                <th>Progres</th>
                <th>Tim AI</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id}>
                  <td>
                    <b>{p.name}</b>
                    <div className="hint">{(p.description || '').slice(0, 80)}</div>
                  </td>
                  <td><span className="badge">{p.status}</span></td>
                  <td><span className="badge warn">{p.priority}</span></td>
                  <td style={{ minWidth: 120 }}>
                    <div className="bar-bg"><div className="bar-fill" style={{ width: `${p.progress || 0}%` }} /></div>
                    <span className="hint">{p.completed_tasks || 0}/{p.total_tasks || 0} task ({p.progress || 0}%)</span>
                  </td>
                  <td>{(p.members || []).map((m) => m.name).join(', ') || '-'}</td>
                  <td>
                    <div className="row" style={{ marginTop: 0 }}>
                      <button className="ghost sm" onClick={() => openDetail(p.id)}>Detail</button>
                      <button
                        className="ghost sm"
                        onClick={() => {
                          setForm({
                            id: p.id,
                            name: p.name,
                            description: p.description || '',
                            status: p.status,
                            priority: p.priority,
                            due_date: p.due_date || '',
                            member_ids: (p.members || []).map((m) => m.id),
                          });
                          setShowForm(true);
                        }}
                      >
                        Edit
                      </button>
                      <button className="danger sm" onClick={() => handleRequestDelete(p)}>Hapus</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSave}>
            <h2>{form.id ? 'Edit Proyek' : 'Buat Proyek Baru'}</h2>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Nama proyek"
              required
            />
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Deskripsi proyek"
              style={{ marginTop: 8 }}
            />
            <div className="row">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                {PRIORITIES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
            </div>
            <h3 style={{ marginTop: 12 }}>Tugaskan AI Employees</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {employees.map((e) => (
                <button
                  type="button"
                  key={e.id}
                  className={`sm ${form.member_ids.includes(e.id) ? '' : 'ghost'}`}
                  onClick={() => toggleMember(e.id)}
                >
                  {e.name} ({e.role_title})
                </button>
              ))}
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <button type="button" className="ghost" onClick={() => setShowForm(false)}>Batal</button>
              <button type="submit">Simpan Proyek</button>
            </div>
          </form>
        </div>
      )}

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0 }}>{selected.name}</h2>
              <button className="ghost sm" onClick={() => setSelected(null)}>Tutup</button>
            </div>
            <p className="hint" style={{ marginTop: 6 }}>{selected.description}</p>
            <div className="row">
              <button className="ok sm" onClick={() => handleEvaluate(selected.id)} disabled={evaluating}>
                {evaluating ? 'AI Manager Mengevaluasi...' : 'Evaluasi & Buat Laporan Akhir (AI Manager)'}
              </button>
            </div>
            {reportText && (
              <div style={{ marginTop: 12 }}>
                <h3>Laporan Akhir AI Manager</h3>
                <pre className="code">{reportText}</pre>
              </div>
            )}
            <h3 style={{ marginTop: 14 }}>Daftar Task ({(selected.tasks || []).length})</h3>
            <div className="list">
              {(selected.tasks || []).map((t) => (
                <div key={t.id} className="item" style={{ justifyContent: 'space-between' }}>
                  <span>#{t.step_order} {t.title} <small className="hint">({t.employee_name || 'Unassigned'})</small></span>
                  <span className="badge">{t.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
