import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GAYA, KANTOR, TAMPIL_PEMILIH_GAYA } from './config';
import { DAFTAR_GAYA, KUNCI_SIMPAN, cariGaya, gayaAwal, type GayaId } from './gaya/daftar';
import { IDLE_LABEL, idleAt, isNight, missionBoard, type DeskState, type IdleSpot } from './office';
import { apiFetch } from './api';
import type { Employee, Task } from './backendTypes';
import { hasActiveTask, mapEmployeesToDesks } from './backendMap';
import TaskPanel from './TaskPanel';

const OfficeScene = lazy(() => import('./OfficeScene'));
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export default function App() {
  const [now, setNow] = useState(() => new Date());
  const [t, setT] = useState(0);
  const [open, setOpen] = useState<DeskState | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskPanelOpen, setTaskPanelOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  const pollRef = useRef<number | null>(null);
  const anchors = useRef(new Map<string, HTMLElement>());
  const boardAnchor = useRef<HTMLElement | null>(null);

  const [gaya, setGaya] = useState<GayaId>(() => {
    let simpanan: string | null = null;
    try { simpanan = localStorage.getItem(KUNCI_SIMPAN); } catch {}
    return gayaAwal(new URLSearchParams(location.search).get('gaya'), simpanan, GAYA);
  });
  const [pilihBuka, setPilihBuka] = useState(false);
  const g = cariGaya(gaya);

  const notify = useCallback((msg: string, err = false) => {
    setToast({ msg, err });
    window.setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 4200);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [eRes, tRes] = await Promise.all([apiFetch<Employee[]>('/employees'), apiFetch<Task[]>('/tasks')]);
      setEmployees(eRes.data || []);
      setTasks(tRes.data || []);
    } catch (e: any) { notify(e.message || 'Gagal memuat data', true); }
  }, [notify]);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    const start = performance.now();
    const id = window.setInterval(() => { setT((performance.now() - start) / 1000); setNow(new Date()); }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const clear = () => { if (pollRef.current) { window.clearInterval(pollRef.current); pollRef.current = null; } };
    const start = () => {
      clear();
      const active = hasActiveTask(tasks, employees);
      if (!active || document.visibilityState !== 'visible') return;
      pollRef.current = window.setInterval(() => { if (document.visibilityState === 'visible') void loadAll(); }, 3000);
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => { clear(); document.removeEventListener('visibilitychange', start); };
  }, [tasks, employees, loadAll]);

  const desks = useMemo(() => mapEmployeesToDesks(employees, tasks), [employees, tasks]);
  const board = useMemo(() => missionBoard(desks), [desks]);
  const time = hm(now);
  const night = isNight(time);
  const withBubble = desks.filter((d) => d.bubble);
  const spotKey = withBubble.length ? withBubble[Math.floor(t / 2.5) % withBubble.length]!.desk.key : null;
  const working = desks.filter((d) => ['kerja', 'laporan', 'belajar'].includes(d.doing.activity)).length;
  const idle = desks.filter((d) => d.doing.activity === 'siaga').length;
  const latar = g.latar && (night ? g.latar.malam : g.latar.siang);

  const gantiGaya = (id: GayaId) => {
    setGaya(id); setPilihBuka(false);
    try { localStorage.setItem(KUNCI_SIMPAN, id); } catch {}
    const q = new URLSearchParams(location.search); q.set('gaya', id);
    history.replaceState(null, '', `${location.pathname}?${q}`);
  };

  return (
    <div className="ko" data-night={night || !!g.malam || undefined} data-gaya={gaya} style={latar ? { background: latar } : undefined}>
      <div className="ko-stage">
        <Suspense fallback={<div className="ko-loading">Menyiapkan kantor…</div>}>
          <OfficeScene desks={desks} night={night} boardCount={Math.min(board.items.length, 8)} anchors={anchors} boardAnchor={boardAnchor} cinematic gaya={gaya} />
        </Suspense>
        {g.tiltShift && <div className="ko-tilt" aria-hidden="true" />}
        <div className="ko-layer">
          {desks.map((d) => (
            <Tag key={d.desk.key} d={d} spot={spotKey === d.desk.key} idle={d.doing.activity === 'siaga' ? idleAt(d.desk.key, t).spot : null}
              refFn={(el) => (el ? anchors.current.set(d.desk.key, el) : anchors.current.delete(d.desk.key))} onOpen={() => setOpen(d)} />
          ))}
          <span className="ko-board-pin" ref={(el) => { boardAnchor.current = el; }}>Mission Board</span>
        </div>
      </div>

      <header className="ko-hud">
        <div className="ko-brand">
          <span className="ko-live" />
          <div>
            <b>{KANTOR.nama}</b>
            <small>{KANTOR.subjudul} · {working} bekerja · {idle} siap · {board.items.length} misi</small>
          </div>
        </div>
        <div className="ko-hud-right">
          <button type="button" className="ko-task-btn" onClick={() => setTaskPanelOpen((v) => !v)}>Task</button>
          <div className="ko-clock">
            <b>{time.replace(':', '.')}</b>
            <small>{HARI[now.getDay()]}, {now.getDate()} {BULAN[now.getMonth()]} {now.getFullYear()}</small>
          </div>
        </div>
      </header>

      <aside className="ko-mini">
        <h2>Mission Board</h2>
        <ul>
          {board.items.slice(0, 3).map((it, i) => <li key={i}><b style={{ color: it.color }}>{it.name}</b> {it.text}</li>)}
          {!board.items.length && <li><span style={{ opacity: .7 }}>Belum ada task aktif.</span></li>}
        </ul>
      </aside>

      {TAMPIL_PEMILIH_GAYA && (
        <nav className="ko-gaya" aria-label="Gaya 3D">
          {pilihBuka && <ul>{DAFTAR_GAYA.map((x) => (
            <li key={x.id}><button type="button" aria-pressed={x.id === gaya} title={x.ket} onClick={() => gantiGaya(x.id as GayaId)}>{x.nama}{x.jenis === 'paduan' && <small>dunia</small>}</button></li>
          ))}</ul>}
          <button type="button" className="ko-gaya-btn" aria-expanded={pilihBuka} onClick={() => setPilihBuka((b) => !b)}>Gaya: {g.nama}</button>
        </nav>
      )}

      {taskPanelOpen && <TaskPanel employees={employees} tasks={tasks} onRefresh={loadAll} notify={notify} onClose={() => setTaskPanelOpen(false)} />}
      {toast && <div className={`ko-toast ${toast.err ? 'err' : ''}`}>{toast.msg}</div>}

      {open && (
        <div className="ko-sheet" role="dialog" aria-label={open.agen.nama} onClick={() => setOpen(null)}>
          <div className="ko-sheet-in" onClick={(e) => e.stopPropagation()}>
            <h3>{open.agen.nama} <small>{open.agen.tugas}</small></h3>
            <p>Sekarang: <b>{open.doing.label}</b></p>
            {open.bubble && <p className="ko-sheet-sum">{open.bubble}</p>}
            {open.urgent.length > 0 && <p className="ko-sheet-urgent">⚠ {open.urgent.join(' · ')}</p>}
            <button type="button" onClick={() => setOpen(null)}>Tutup</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Tag({ d, spot, idle, refFn, onOpen }: { d: DeskState; spot: boolean; idle: IdleSpot | null; refFn: (el: HTMLElement | null) => void; onOpen: () => void }) {
  const label = idle ? IDLE_LABEL[idle] : d.doing.label;
  const a = d.doing.activity;
  const think = a === 'kerja' ? '</>' : a === 'laporan' ? '…' : a === 'belajar' ? '📚' : idle === 'kopi' ? '☕' : idle === 'papan' ? '📋' : idle === 'sofa' ? '💬' : null;
  return (
    <div className="ko-tag" ref={refFn} data-act={a} style={{ ['--agent' as string]: d.desk.color }}>
      <div className="ko-tag-in">
        {d.bubble && spot && a !== 'pulang' && <p className="ko-bubble">{d.bubble}</p>}
        {think && !(d.bubble && spot) && <span className="ko-think">{think}</span>}
        <div className="ko-tag-row">
          <button type="button" className="ko-name" onClick={onOpen}>
            <span className="ko-dot" />
            {d.agen.nama}
            <span className="ko-name-act">{label}</span>
          </button>
          {d.urgent.length > 0 && <span className="ko-urgent">!</span>}
        </div>
      </div>
    </div>
  );
}
