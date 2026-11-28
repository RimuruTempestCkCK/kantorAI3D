import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import ModelSelector, { useGeminiModels } from './ModelSelector';

export default function WorkspaceApprovalsView({ mode, notify, onRefresh }) {
  const [projects, setProjects] = useState([]);
  const [selectedProj, setSelectedProj] = useState('');
  const [files, setFiles] = useState([]);
  const [viewFile, setViewFile] = useState(null);
  const [newFilename, setNewFilename] = useState('');
  const [newContent, setNewContent] = useState('');

  const [approvals, setApprovals] = useState([]);
  const [activities, setActivities] = useState([]);
  const [settings, setSettings] = useState(null);
  const [defaultModel, setDefaultModel] = useState('');
  const [savingModel, setSavingModel] = useState(false);
  const [geminiTesting, setGeminiTesting] = useState(false);
  const { models: availableModels, source: modelSource, loading: modelsLoading, reload: reloadModels } = useGeminiModels();

  async function loadWorkspaceProjects() {
    const res = await apiFetch('/projects');
    const list = res.data || [];
    setProjects(list);
    if (list.length > 0 && !selectedProj) {
      setSelectedProj(String(list[0].id));
    }
  }

  async function loadProjectFiles(pid) {
    if (!pid) return;
    const res = await apiFetch(`/projects/${pid}/workspace`);
    setFiles(res.data || []);
  }

  useEffect(() => {
    if (mode === 'workspace') {
      loadWorkspaceProjects().catch((e) => notify(e.message, true));
    } else if (mode === 'approvals') {
      apiFetch('/approvals').then((r) => setApprovals(r.data || [])).catch((e) => notify(e.message, true));
    } else if (mode === 'activities') {
      apiFetch('/activities?limit=100').then((r) => setActivities(r.data || [])).catch((e) => notify(e.message, true));
    } else if (mode === 'settings') {
      apiFetch('/settings').then((r) => {
        setSettings(r.data);
        setDefaultModel(r.data?.gemini_model || '');
      }).catch((e) => notify(e.message, true));
    }
  }, [mode]);

  useEffect(() => {
    if (mode === 'workspace' && selectedProj) {
      loadProjectFiles(selectedProj).catch((e) => notify(e.message, true));
    }
  }, [selectedProj, mode]);

  async function handleSaveWorkspaceFile(e) {
    e.preventDefault();
    if (!selectedProj) return;
    try {
      await apiFetch(`/projects/${selectedProj}/workspace`, {
        method: 'POST',
        body: JSON.stringify({ filename: newFilename, content: newContent }),
      });
      setNewFilename('');
      setNewContent('');
      notify('File disimpan ke workspace proyek.');
      loadProjectFiles(selectedProj);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleReadFile(fid) {
    try {
      const res = await apiFetch(`/workspace/files/${fid}`);
      setViewFile(res.data);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleRequestDeleteFile(f) {
    if (!window.confirm(`Ajukan penghapusan file "${f.filename}" ke Approval System?`)) return;
    try {
      await apiFetch('/approvals', {
        method: 'POST',
        body: JSON.stringify({
          action_type: 'delete_workspace_file',
          target_type: 'workspace_file',
          target_id: String(f.id),
          project_id: Number(selectedProj),
          title: `Hapus File Workspace: ${f.filename}`,
          description: 'Penghapusan file workspace memerlukan persetujuan pemilik.',
        }),
      });
      notify('Permintaan approval penghapusan file dikirim.');
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleDecide(id, decision) {
    try {
      await apiFetch(`/approvals/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      notify(`Approval ${decision}.`);
      const r = await apiFetch('/approvals');
      setApprovals(r.data || []);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleSaveDefaultModel(applyToAll = false) {
    if (!defaultModel.trim()) return;
    setSavingModel(true);
    try {
      await apiFetch('/settings', {
        method: 'PUT',
        body: JSON.stringify({
          default_gemini_model: defaultModel.trim(),
          apply_to_all_employees: applyToAll,
        }),
      });
      setSettings((prev) => (prev ? { ...prev, gemini_model: defaultModel.trim() } : prev));
      notify(
        applyToAll
          ? `Model default diubah ke ${defaultModel.trim()} & diterapkan ke semua agent.`
          : `Model default disimpan: ${defaultModel.trim()}`
      );
      if (onRefresh) await onRefresh();
    } catch (err) {
      notify(err.message, true);
    } finally {
      setSavingModel(false);
    }
  }

  async function handleTestGemini() {
    setGeminiTesting(true);
    try {
      const res = await apiFetch('/settings/test-gemini', {
        method: 'POST',
        body: JSON.stringify({ model: defaultModel || undefined }),
      });
      notify(`Gemini OK (${res.data.model}, ${res.data.latency_ms} ms): ${res.data.reply}`);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setGeminiTesting(false);
    }
  }

  if (mode === 'workspace') {
    return (
      <div className="grid-2">
        <div className="card">
          <h2>AI Workspace Proyek</h2>
          <select value={selectedProj} onChange={(e) => setSelectedProj(e.target.value)} style={{ marginBottom: 12 }}>
            {projects.length === 0 && <option value="">Belum ada proyek</option>}
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="list" style={{ maxHeight: 360 }}>
            {files.length === 0 ? (
              <p className="hint">Belum ada file di workspace proyek ini.</p>
            ) : (
              files.map((f) => (
                <div key={f.id} className="item" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <b>{f.filename}</b>
                    <div className="hint">{f.employee_name || 'Owner'} · {f.file_size} B</div>
                  </div>
                  <div className="row" style={{ marginTop: 0, flex: 'none' }}>
                    <button className="ghost sm" onClick={() => handleReadFile(f.id)}>Buka</button>
                    <a href={`/api/workspace/files/${f.id}/download`} className="badge" style={{ textDecoration: 'none', padding: '5px 8px' }}>
                      Unduh
                    </a>
                    <button className="danger sm" onClick={() => handleRequestDeleteFile(f)}>Hapus</button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card">
          <h2>Buat / Simpan File ke Workspace</h2>
          <form onSubmit={handleSaveWorkspaceFile}>
            <input value={newFilename} onChange={(e) => setNewFilename(e.target.value)} placeholder="Nama file, mis. catatan.md" required />
            <textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Isi dokumen atau kode..."
              style={{ marginTop: 8, minHeight: 220 }}
              required
            />
            <div className="row">
              <button type="submit" disabled={!selectedProj}>Simpan ke Workspace</button>
            </div>
          </form>
        </div>

        {viewFile && (
          <div className="modal-backdrop" onClick={() => setViewFile(null)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0 }}>{viewFile.file.filename}</h2>
                <button className="ghost sm" onClick={() => setViewFile(null)}>Tutup</button>
              </div>
              <pre className="code" style={{ marginTop: 10 }}>{viewFile.content}</pre>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'approvals') {
    return (
      <div className="card">
        <h2>Approval System (Tindakan Berisiko)</h2>
        <p className="hint" style={{ marginBottom: 12 }}>
          Penghapusan proyek, penghapusan file workspace, atau perubahan berisiko membutuhkan persetujuan Pemilik Kantor.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Permintaan</th>
                <th>Tipe</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {approvals.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.title}</b><div className="hint">{a.description}</div></td>
                  <td>{a.action_type}</td>
                  <td><span className={`badge ${a.status === 'Approved' ? 'ok' : a.status === 'Rejected' ? 'err' : 'warn'}`}>{a.status}</span></td>
                  <td>
                    {a.status === 'Pending' ? (
                      <div className="row" style={{ marginTop: 0 }}>
                        <button className="ok sm" onClick={() => handleDecide(a.id, 'Approved')}>Setujui</button>
                        <button className="danger sm" onClick={() => handleDecide(a.id, 'Rejected')}>Tolak</button>
                      </div>
                    ) : (
                      <span className="hint">Oleh {a.reviewer_name || 'Owner'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'activities') {
    return (
      <div className="card">
        <h2>Activity Logs</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Tipe</th>
                <th>Aktor</th>
                <th>Deskripsi</th>
              </tr>
            </thead>
            <tbody>
              {activities.map((a) => (
                <tr key={a.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{a.created_at}</td>
                  <td><span className="badge">{a.activity_type}</span></td>
                  <td>{a.employee_name || a.user_name || 'Sistem'}</td>
                  <td>{a.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>Pengaturan &amp; Koneksi Gemini API</h2>
      {settings ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="row">
            <div className="stat">
              <b>{settings.gemini_configured ? 'Terkonfigurasi' : 'Belum Diatur'}</b>
              <span>Status GEMINI_API_KEY (.env)</span>
            </div>
            <div className="stat">
              <b>{settings.gemini_model}</b>
              <span>Model Gemini Default</span>
            </div>
            <div className="stat">
              <b>{settings.app_env}</b>
              <span>Environment</span>
            </div>
          </div>

          <div className="card" style={{ background: 'var(--panel2)', marginTop: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>Ganti Model Gemini Default</h3>
              <span className="badge">{modelSource === 'api' ? 'Live dari Gemini API' : 'Daftar Preset'}</span>
            </div>
            <div className="row" style={{ marginTop: 0 }}>
              <ModelSelector
                value={defaultModel}
                models={availableModels}
                onChange={(val) => setDefaultModel(val)}
                disabled={savingModel}
                ariaLabel="Model Gemini Default"
              />
              <button
                type="button"
                className="ghost sm auto"
                onClick={reloadModels}
                disabled={modelsLoading}
              >
                {modelsLoading ? 'Memuat...' : 'Refresh Model'}
              </button>
            </div>
            <div className="row">
              <button
                type="button"
                className="sm"
                onClick={() => handleSaveDefaultModel(false)}
                disabled={savingModel || !defaultModel.trim()}
              >
                {savingModel ? 'Menyimpan...' : 'Simpan Model Default'}
              </button>
              <button
                type="button"
                className="ok sm"
                onClick={() => handleSaveDefaultModel(true)}
                disabled={savingModel || !defaultModel.trim()}
              >
                Terapkan ke Semua Agent
              </button>
              <button type="button" className="ghost sm" onClick={handleTestGemini} disabled={geminiTesting}>
                {geminiTesting ? 'Menguji...' : 'Tes Koneksi Model Ini'}
              </button>
            </div>
            <p className="hint" style={{ marginTop: 8 }}>
              Model default dipakai untuk AI baru &amp; fallback. Anda juga bisa mengganti model per-agent di tab Kantor atau langsung di Chat.
            </p>
          </div>
        </div>
      ) : (
        <p className="hint">Memuat pengaturan...</p>
      )}
    </div>
  );
}
