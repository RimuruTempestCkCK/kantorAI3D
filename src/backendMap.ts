import type { DeskState, Doing, Activity } from './office';
import type { Employee, Task } from './backendTypes';

const COLORS = ['#e4572e', '#2a9d8f', '#8e6bd8', '#f2b134', '#3a86ff', '#ff5d8f', '#6c5ce7', '#00b894', '#fd79a8'];
const ROOMS = ['bizdev', 'keuangan', 'studio'] as const;
const SLOTS = [
  { x: -5.2, z: -1.4 }, { x: -3.2, z: -1.4 }, { x: -4.2, z: 1.2 },
  { x: 0.6, z: -0.2 }, { x: 3.6, z: -1.2 }, { x: 5.4, z: 0.8 },
  { x: -6.0, z: 1.2 }, { x: 1.2, z: 1.2 }, { x: 4.5, z: 1.2 },
];

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);

function roomFor(emp: Employee, i: number) {
  const role = `${emp.role_title || ''} ${emp.department || ''}`.toLowerCase();
  if (/finance|keuangan|admin|hr|manager|operasi/.test(role)) return 'keuangan';
  if (/design|ui|ux|studio|creative|marketing|content/.test(role)) return 'studio';
  if (/biz|sales|research|riset|dev|engineer|qa|tech/.test(role)) return 'bizdev';
  return ROOMS[i % ROOMS.length];
}

export function activeTaskForEmployee(tasks: Task[], empId: number): Task | undefined {
  const active = tasks.filter((t) => Number(t.assigned_employee_id) === Number(empId) && (t.status === 'In Progress' || t.status === 'Planning' || t.status === 'Queued'));
  return active.sort((a, b) => Number(b.id) - Number(a.id))[0];
}

export function mapEmployeesToDesks(employees: Employee[], tasks: Task[]): DeskState[] {
  const active = employees.filter((e) => Number(e.is_active) !== 0);
  return active.map((emp, i) => {
    const room = roomFor(emp, i);
    const slot = SLOTS[i] || { x: -5.2 + (i % 3) * 2, z: -1.4 + Math.floor(i / 3) * 2.2 };
    const task = activeTaskForEmployee(tasks, emp.id);
    let doing: Doing;
    let bubble: string | null = null;
    const urgent: string[] = [];
    const waiting: string[] = [];

    if (emp.status === 'thinking') {
      const label = clip(emp.current_task_label || 'Menyusun rencana…', 42);
      doing = { activity: 'belajar', label };
      bubble = clip(emp.current_task_label || 'Menyusun rencana…', 90);
    } else if (emp.status === 'reviewing') {
      const label = clip(emp.current_task_label || 'Review Auto QA…', 42);
      doing = { activity: 'laporan', label };
      bubble = clip(emp.current_task_label || 'Review Auto QA…', 90);
    } else if (task && (task.status === 'In Progress' || task.status === 'Planning')) {
      const label = clip(task.title || 'Mengerjakan task...', 42);
      doing = { activity: 'kerja', label };
      bubble = clip(task.title || 'Mengerjakan task...', 90);
    } else if (task && task.status === 'Queued') {
      doing = { activity: 'siaga', label: 'Antrean task…' };
      waiting.push(clip(task.title, 48));
    } else if (emp.status === 'error') {
      doing = { activity: 'siaga', label: 'Error' };
      urgent.push('Butuh perhatian');
    } else if (emp.status === 'working') {
      doing = { activity: 'kerja', label: clip(emp.current_task_label || 'Bekerja...', 42) };
      bubble = clip(emp.current_task_label || 'Bekerja...', 90);
    } else {
      doing = { activity: 'siaga', label: 'Siap menerima perintah' };
    }

    return {
      desk: { key: String(emp.id), room, color: emp.avatar_config?.shirt || COLORS[i % COLORS.length], x: slot.x, z: slot.z },
      agen: { key: String(emp.id), nama: emp.name, tugas: emp.role_title, ruang: room, warna: emp.avatar_config?.shirt || COLORS[i % COLORS.length], x: slot.x, z: slot.z },
      doing,
      bubble,
      waiting,
      urgent,
    };
  });
}

export function hasActiveTask(tasks: Task[], employees: Employee[] = []) {
  if (tasks.some((t) => t.status === 'In Progress' || t.status === 'Planning' || t.status === 'Queued')) {
    return true;
  }
  return employees.some((e) => e.status === 'working' || e.status === 'thinking' || e.status === 'reviewing');
}
