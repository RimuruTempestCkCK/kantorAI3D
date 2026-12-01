import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from './api';
import type { ActivityLogItem, DiffResult, Employee, FilePreviewResult, Task, WorkspaceItem } from './backendTypes';

type StudioTab = 'tasks' | 'workspace' | 'diff' | 'timeline' | 'manager';
type DiffMode = 'unified' | 'original' | 'modified';

const PRIORITY = ['Low', 'Medium', 'High', 'Critical'];
function badge(s: string) {
  if (s === 'Completed' || s === 'created' || s === 'qa_passed') return 'ok';
  if (s === 'Failed' || s === 'deleted' || s === 'qa_failed' || s === 'ai_execution_failed') return 'err';
  if (s === 'In Progress' || s === 'Planning' || s === 'Pending' || s === 'Queued' || s === 'modified') return 'warn';
  return '';
}
function fmt(v?: string | null) {
  if (!v) return '-';
  const d = new Date(String(v).replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('id-ID', { hour12: false });
}

export default function TaskPanel({ employees, tasks, onRefresh, notify, onClose }: {
  employees: Employee[]; tasks: Task[]; onRefresh: () => Promise<void> | void; notify: (m: string, err?: boolean) => void; onClose: () => void;
}) {
  const [tab, setTab] = useState<StudioTab>('tasks');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<Task | null>(null);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [autoQa, setAutoQa] = useState(true);
  const [form, setForm] = useState({ title: '', description: '', assigned_employee_id: '', priority: 'Medium', input_data: '' });

  // Workspace Viewer state
  const [wsItems, setWsItems] = useState<WorkspaceItem[]>([]);
  const [wsFilterTask, setWsFilterTask] = useState(false);
  const [wsPreview, setWsPreview] = useState<FilePreviewResult | null>(null);
  const [wsSelected, setWsSelected] = useState<WorkspaceItem | null>(null);

  // Diff Viewer state
  const [diffTarget, setDiffTarget] = useState<{ taskId: number; path: string } | null>(null);
  const [diffData, setDiffData] = useState<DiffResult | null>(null);
  const [diffMode, setDiffMode] = useState<DiffMode>('unified');

  // Timeline state
  const [timeline, setTimeline] = useState<ActivityLogItem[]>([]);

  // AI Manager state
  const [mgrInstruction, setMgrInstruction] = useState('');
  const [mgrPlan, setMgrPlan] = useState<{ project_id: number; project_title?: string; project_summary?: string; tasks: Array<Record<string, any>> } | null>(null);
  const [mgrReport, setMgrReport] = useState<string>('');

  const activeEmployees = useMemo(() => employees.filter((e) => Number(e.is_active) !== 0), [employees]);
  const selected = useMemo(() => tasks.find((t) => Number(t.id) === Number(selectedId)) || null, [tasks, selectedId]);

  useEffect(() => {
    if (!tasks.length) { setSelectedId(null); setDetail(null); return; }
    if (!selectedId || !tasks.some((t) => Number(t.id) === Number(selectedId))) setSelectedId(Number(tasks[0].id));
  }, [tasks, selectedId]);

  const loadDetail = useCallback(async (id: number | null, silent = false) => {
    if (!id) { setDetail(null); return; }
    try { const r = await apiFetch<Task>(`/tasks/${id}`); setDetail((r.data as Task) || null); }
    catch (e: any) { if (!silent) notify(e.message || 'Gagal memuat detail task', true); }
  }, [notify]);

  useEffect(() => { void loadDetail(selectedId); }, [selectedId, loadDetail]);

  // Auto-refresh detail task ketika status Queued / In Progress
  useEffect(() => {
    const cur = detail || selected;
    if (!cur || (cur.status !== 'Queued' && cur.status !== 'In Progress')) return;
    const id = window.setInterval(() => { void loadDetail(Number(cur.id), true); }, 3000);
    return () => window.clearInterval(id);
  }, [detail, selected, loadDetail]);

  const loadWorkspace = useCallback(async () => {
    try {
      const q = wsFilterTask && selectedId ? `?task_id=${selectedId}` : '';
      const r = await apiFetch<WorkspaceItem[]>(`/studio/workspace${q}`);
      setWsItems(r.data || []);
    } catch (e: any) { notify(e.message || 'Gagal memuat Workspace Viewer', true); }
  }, [wsFilterTask, selectedId, notify]);

  const loadTimeline = useCallback(async () => {
    try {
      const r = await apiFetch<ActivityLogItem[]>('/activities?limit=60');
      setTimeline(r.data || []);
    } catch (e: any) { notify(e.message || 'Gagal memuat Activity Timeline', true); }
  }, [notify]);

  useEffect(() => { if (tab === 'workspace') void loadWorkspace(); }, [tab, loadWorkspace]);
  useEffect(() => { if (tab === 'timeline') void loadTimeline(); }, [tab, loadTimeline]);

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
      const r = await apiFetch<Task>('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description: form.description.trim() || undefined,
          assigned_employee_id: form.assigned_employee_id ? Number(form.assigned_employee_id) : undefined,
          priority: form.priority,
          input_data: form.input_data.trim() || undefined,
        }),
      });
      notify('Task dibuat.');
      setForm({ title: '', description: '', assigned_employee_id: '', priority: 'Medium', input_data: '' });
      const id = (r.data as any)?.id; if (id) setSelectedId(Number(id));
    });
  };

  const assign = (taskId: number, employeeId: string) => run(`assign-${taskId}`, async () => {
    await apiFetch(`/tasks/${taskId}/assign`, { method: 'POST', body: JSON.stringify({ assigned_employee_id: Number(employeeId) || 0 }) });
    notify('Penugasan diperbarui.');
  });

  const execute = (task: Task) => run(`exec-${task.id}`, async () => {
    const r = await apiFetch<{ status?: string; queued?: boolean }>(`/tasks/${task.id}/execute`, {
      method: 'POST',
      body: JSON.stringify({ auto_qa: autoQa }),
    });
    notify(r.message || 'Task masuk antrean eksekusi.');
  });

  const cancel = (task: Task) => {
    if (!confirm(`Batalkan task "${task.title}"?`)) return;
    return run(`cancel-${task.id}`, async () => {
      const r = await apiFetch(`/tasks/${task.id}/cancel`, { method: 'POST' });
      notify(r.message || 'Task dibatalkan.');
    });
  };

  const openVsCode = (taskId: number, path: string) => run(`vscode-${taskId}-${path}`, async () => {
    const r = await apiFetch(`/tasks/${taskId}/open-vscode`, { method: 'POST', body: JSON.stringify({ path }) });
    notify(r.message || `Dibuka di VS Code: ${path}`);
  });

  const previewFile = async (item: WorkspaceItem) => {
    setWsSelected(item);
    setWsPreview(null);
    if (!item.exists) return;
    try {
      const r = await apiFetch<FilePreviewResult>(`/studio/file?path=${encodeURIComponent(item.path)}`);
      setWsPreview(r.data || null);
    } catch (e: any) { notify(e.message || 'Preview file ditolak/gagal', true); }
  };

  const openDiff = async (taskId: number, path: string, mode: DiffMode = 'unified') => {
    setDiffTarget({ taskId, path });
    setDiffMode(mode);
    setTab('diff');
    setDiffData(null);
    try {
      const r = await apiFetch<DiffResult>(`/studio/diff?task_id=${taskId}&path=${encodeURIComponent(path)}`);
      setDiffData(r.data || null);
    } catch (e: any) { notify(e.message || 'Gagal memuat diff', true); }
  };

  const runManagerPlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mgrInstruction.trim()) return;
    return run('mgr-plan', async () => {
      setMgrReport('');
      const r = await apiFetch<any>('/manager/plan', { method: 'POST', body: JSON.stringify({ instruction: mgrInstruction.trim() }) });
      setMgrPlan(r.data || null);
      notify(r.message || 'Andre selesai menyusun rencana.');
    });
  };

  const runManagerWorkflow = () => {
    if (!mgrPlan?.project_id) return;
    return run('mgr-wf', async () => {
      const r = await apiFetch(`/manager/projects/${mgrPlan.project_id}/run-workflow`, { method: 'POST' });
      notify(r.message || 'Workflow dijalankan.');
      setTab('tasks');
    });
  };

  const runManagerEvaluate = () => {
    if (!mgrPlan?.project_id) return;
    return run('mgr-eval', async () => {
      const r = await apiFetch<{ report: string }>(`/manager/projects/${mgrPlan.project_id}/evaluate`, { method: 'POST' });
      setMgrReport(r.data?.report || '');
      notify(r.message || 'Laporan akhir Andre siap.');
    });
  };

  const shown = detail || selected;
  const shownOutput = detail?.output_result || shown?.output_result || '';
  const changedFiles = useMemo(() => {
    const metaChanges = detail?.run_meta?.file_changes;
    if (metaChanges) {
      return Array.from(new Set([...(metaChanges.created || []), ...(metaChanges.modified || [])]));
    }
    const idx = shownOutput.indexOf('## 📂 Ringkasan Perubahan File');
    if (idx === -1) return [];
    const section = shownOutput.slice(idx);
    const matches = Array.from(section.matchAll(/^- `([^`]+)`/gm)).map((m) => m[1]);
    return Array.from(new Set(matches));
  }, [detail, shownOutput]);

  return (
    <div className="ko-task-overlay" role="dialog" aria-label="AI Development Studio" onClick={onClose}>
      <div className="ko-task-panel" onClick={(e) => e.stopPropagation()}>
        <div className="ko-task-head">
          <div className="ko-studio-tabs" role="tablist">
            <button type="button" className={tab === 'tasks' ? 'active' : ''} onClick={() => setTab('tasks')}>Tasks ({tasks.length})</button>
            <button type="button" className={tab === 'workspace' ? 'active' : ''} onClick={() => setTab('workspace')}>Workspace</button>
            <button type="button" className={tab === 'diff' ? 'active' : ''} onClick={() => setTab('diff')}>Diff</button>
            <button type="button" className={tab === 'timeline' ? 'active' : ''} onClick={() => setTab('timeline')}>Timeline</button>
            <button type="button" className={tab === 'manager' ? 'active' : ''} onClick={() => setTab('manager')}>AI Manager</button>
          </div>
          <div className="ko-task-head-actions">
            <button type="button" onClick={onClose}>Tutup</button>
          </div>
        </div>

        {tab === 'tasks' && (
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
              <label className="ko-check-row"><input type="checkbox" checked={autoQa} onChange={(e) => setAutoQa(e.target.checked)} /> Auto QA (php -l / npm build)</label>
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
                <div className="ko-task-item-sub">ID #{shown.id}{shown.project_name ? ` · ${shown.project_name}` : ''}{detail?.run_meta?.pid ? ` · PID ${detail.run_meta.pid}` : ''}</div>
                <select value={shown.assigned_employee_id || ''} onChange={(e) => assign(Number(shown.id), e.target.value)} disabled={!!busy[`assign-${shown.id}`] || shown.status === 'In Progress' || shown.status === 'Queued'} aria-label="Tugaskan agent">
                  <option value="">Belum ditugaskan</option>
                  {activeEmployees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name} - {emp.role_title}</option>)}
                </select>
                <div className="ko-task-row">
                  <button type="button" onClick={() => execute(shown)} disabled={!!busy[`exec-${shown.id}`] || shown.status === 'In Progress' || shown.status === 'Queued' || shown.status === 'Cancelled' || !shown.assigned_employee_id}>
                    {shown.status === 'Queued' ? 'Dalam Antrean...' : shown.status === 'In Progress' ? 'Berjalan (Async)...' : busy[`exec-${shown.id}`] ? 'Memulai...' : 'Run Task'}
                  </button>
                  <button type="button" className="danger" onClick={() => cancel(shown)} disabled={!!busy[`cancel-${shown.id}`] || shown.status === 'Completed' || shown.status === 'Cancelled'}>{busy[`cancel-${shown.id}`] ? 'Membatalkan...' : 'Cancel'}</button>
                </div>
                <div className="ko-task-meta"><div><span>Mulai:</span> {fmt(shown.started_at)}</div><div><span>Selesai:</span> {fmt(shown.completed_at)}</div></div>
                {shown.description && <div className="ko-task-box"><div className="ko-task-label">Deskripsi</div>{shown.description}</div>}
                {shown.input_data && <div className="ko-task-box"><div className="ko-task-label">Input</div>{shown.input_data}</div>}
                {shown.error_message && <div className="ko-task-box err"><div className="ko-task-label">Error</div><pre>{shown.error_message}</pre></div>}
                {detail?.run_meta?.qa_result?.ran && (
                  <div className={`ko-task-box ${detail.run_meta.qa_result.ok ? '' : 'err'}`}>
                    <div className="ko-task-label">Auto QA ({detail.run_meta.qa_result.ok ? 'Lulus' : 'Gagal'})</div>
                    {detail.run_meta.qa_result.checks.map((c, idx) => (
                      <div key={idx} className="ko-qa-line">{c.ok ? '✅' : '❌'} <code>{c.command}</code> (exit {c.exit_code}, {c.duration_ms} ms)</div>
                    ))}
                  </div>
                )}
                {changedFiles.length > 0 && (
                  <div className="ko-task-box">
                    <div className="ko-task-label">File Berubah</div>
                    <div className="ko-file-actions">
                      {changedFiles.map((fp) => (
                        <div key={fp} className="ko-file-chip">
                          <code>{fp}</code>
                          <button type="button" onClick={() => openDiff(Number(shown.id), fp)}>Diff</button>
                          <button type="button" onClick={() => openVsCode(Number(shown.id), fp)} disabled={!!busy[`vscode-${shown.id}-${fp}`]}>VS Code</button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {shownOutput && <div className="ko-task-box"><div className="ko-task-label">Output</div><pre>{shownOutput}</pre></div>}
              </>}
            </div>
          </div>
        )}

        {tab === 'workspace' && (
          <div className="ko-ws-grid">
            <div className="ko-task-list">
              <div className="ko-task-row" style={{ marginBottom: 6 }}>
                <label className="ko-check-row"><input type="checkbox" checked={wsFilterTask} onChange={(e) => setWsFilterTask(e.target.checked)} /> Filter task terpilih</label>
                <button type="button" onClick={() => void loadWorkspace()}>Refresh</button>
              </div>
              {wsItems.map((it, idx) => (
                <button key={`${it.task_id}-${it.path}-${it.change_type}-${idx}`} type="button" className={`ko-task-item ${wsSelected?.path === it.path && wsSelected?.task_id === it.task_id ? 'sel' : ''}`} onClick={() => void previewFile(it)}>
                  <div className="ko-task-item-top"><b>{it.path}</b><span className={`ko-badge ${badge(it.change_type)}`}>{it.change_type}</span></div>
                  <div className="ko-task-item-sub">#{it.task_id} · {it.employee_name || '-'} · {fmt(it.changed_at)}</div>
                </button>
              ))}
              {!wsItems.length && <div className="ko-task-empty">Belum ada aktivitas file Hermes.</div>}
            </div>
            <div className="ko-task-detail">
              {!wsSelected ? <div className="ko-task-empty">Pilih file untuk preview & buka di VS Code.</div> : <>
                <div className="ko-task-item-top"><b>{wsSelected.path}</b><span className={`ko-badge ${badge(wsSelected.change_type)}`}>{wsSelected.change_type}</span></div>
                <div className="ko-task-item-sub">Task #{wsSelected.task_id}: {wsSelected.task_title} · Agent: {wsSelected.employee_name || '-'}</div>
                <div className="ko-task-row">
                  <button type="button" onClick={() => openVsCode(wsSelected.task_id, wsSelected.path)} disabled={!wsSelected.exists}>Open in VS Code</button>
                  <button type="button" onClick={() => openDiff(wsSelected.task_id, wsSelected.path)}>Lihat Diff</button>
                </div>
                {!wsSelected.exists && <div className="ko-task-box err">File sudah dihapus dari disk.</div>}
                {wsPreview && !wsPreview.previewable && <div className="ko-task-box">File biner atau melebihi batas preview ({wsPreview.size} bytes).</div>}
                {wsPreview && wsPreview.previewable && (
                  <div className="ko-task-box"><div className="ko-task-label">Preview ({wsPreview.size} bytes)</div><pre>{wsPreview.content}</pre></div>
                )}
              </>}
            </div>
          </div>
        )}

        {tab === 'diff' && (
          <div className="ko-diff-wrap">
            {!diffTarget ? (
              <div className="ko-task-empty">Pilih tombol <b>Diff</b> pada file berubah di tab Tasks atau Workspace.</div>
            ) : !diffData ? (
              <div className="ko-task-empty">Memuat diff {diffTarget.path}...</div>
            ) : <>
              <div className="ko-task-item-top">
                <div><b>{diffData.path}</b> <span className={`ko-badge ${badge(diffData.change_type)}`}>{diffData.change_type}</span> <span className="ko-badge">{diffData.source}</span></div>
                <div className="ko-task-row" style={{ flex: '0 0 auto' }}>
                  <button type="button" onClick={() => setDiffMode('unified')}>Unified Diff</button>
                  <button type="button" onClick={() => setDiffMode('original')}>Open Original</button>
                  <button type="button" onClick={() => setDiffMode('modified')}>Open Modified</button>
                  <button type="button" onClick={() => openVsCode(diffTarget.taskId, diffTarget.path)} disabled={!diffData.exists_on_disk}>Open in VS Code</button>
                </div>
              </div>
              {diffMode === 'unified' && (
                <div className="ko-diff-view">
                  {(diffData.unified_diff || '(Tidak ada perbedaan)').split('\n').map((line, i) => {
                    const cls = line.startsWith('+') && !line.startsWith('+++') ? 'add' : line.startsWith('-') && !line.startsWith('---') ? 'del' : line.startsWith('@@') ? 'hdr' : '';
                    return <div key={i} className={`ko-diff-line ${cls}`}>{line || ' '}</div>;
                  })}
                </div>
              )}
              {diffMode === 'original' && <div className="ko-task-box"><div className="ko-task-label">Original Content</div><pre>{diffData.original_content || '(File baru / kosong)'}</pre></div>}
              {diffMode === 'modified' && <div className="ko-task-box"><div className="ko-task-label">Modified Content</div><pre>{diffData.modified_content || '(Kosong / dihapus)'}</pre></div>}
            </>}
          </div>
        )}

        {tab === 'timeline' && (
          <div className="ko-tl-wrap">
            <div className="ko-task-row" style={{ marginBottom: 8 }}>
              <span className="ko-task-label">Event aktual backend (tersimpan di SQLite)</span>
              <button type="button" style={{ flex: '0 0 auto' }} onClick={() => void loadTimeline()}>Refresh</button>
            </div>
            <div className="ko-tl-list">
              {timeline.map((ev) => (
                <div key={ev.id} className="ko-tl-item">
                  <div className="ko-task-item-top">
                    <span className={`ko-badge ${badge(ev.activity_type)}`}>{ev.activity_type}</span>
                    <span className="ko-task-label">{fmt(ev.created_at)}</span>
                  </div>
                  <div>{ev.description}</div>
                  <div className="ko-task-item-sub">{ev.employee_name ? `Agent: ${ev.employee_name}` : ''}{ev.task_id ? ` · Task #${ev.task_id}` : ''}</div>
                </div>
              ))}
              {!timeline.length && <div className="ko-task-empty">Belum ada aktivitas tercatat.</div>}
            </div>
          </div>
        )}

        {tab === 'manager' && (
          <div className="ko-ws-grid">
            <form className="ko-task-form" onSubmit={runManagerPlan}>
              <div className="ko-task-label">Instruksi untuk Andre (AI Manager · Gemini)</div>
              <textarea value={mgrInstruction} onChange={(e) => setMgrInstruction(e.target.value)} placeholder="Contoh: Periksa dan rapikan komponen Task Management lalu buat dokumentasi singkat." rows={4} required />
              <button type="submit" disabled={!!busy['mgr-plan'] || !mgrInstruction.trim()}>{busy['mgr-plan'] ? 'Andre sedang berpikir...' : 'Buat Rencana (Andre)'}</button>
              {mgrPlan?.project_id && (
                <div className="ko-task-row">
                  <button type="button" onClick={runManagerWorkflow} disabled={!!busy['mgr-wf']}>{busy['mgr-wf'] ? 'Menjalankan...' : 'Jalankan Workflow'}</button>
                  <button type="button" onClick={runManagerEvaluate} disabled={!!busy['mgr-eval']}>{busy['mgr-eval'] ? 'Mengevaluasi...' : 'Laporan Akhir'}</button>
                </div>
              )}
            </form>
            <div className="ko-task-detail">
              {!mgrPlan ? <div className="ko-task-empty">Masukkan instruksi agar Andre menyusun rencana dan membagi task ke tim.</div> : <>
                <div className="ko-task-item-top"><b>{mgrPlan.project_title || `Proyek #${mgrPlan.project_id}`}</b><span className="ko-badge ok">Project #{mgrPlan.project_id}</span></div>
                {mgrPlan.project_summary && <div className="ko-task-box">{mgrPlan.project_summary}</div>}
                {mgrPlan.tasks.map((t) => (
                  <div key={t.id} className="ko-task-box">
                    <div className="ko-task-item-top"><b>#{t.step_order} {t.title}</b><span className="ko-badge">{t.employee_slug}</span></div>
                    <div className="ko-task-item-sub">{t.reason || t.description}{t.requires_approval ? ' · ⚠️ Butuh Approval' : ''}</div>
                  </div>
                ))}
                {mgrReport && <div className="ko-task-box"><div className="ko-task-label">Laporan Akhir Andre</div><pre>{mgrReport}</pre></div>}
              </>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
