import React, { useEffect, useState } from 'react';
import { apiFetch, setCsrfToken } from './api/client';
import LoginView from './components/LoginView';
import OfficeDashboard from './components/OfficeDashboard';
import ChatView from './components/ChatView';
import WorkspaceApprovalsView from './components/WorkspaceApprovalsView';

const NAV_ITEMS = [
  ['office', 'Kantor'],
  ['chat', 'Chat'],
  ['settings', 'Settings'],
];

export default function App() {
  // LOGIN DIKOMENTARI - langsung masuk tanpa login
  const [user, setUser] = useState({ id: 1, name: 'Roni (Owner)', role: 'owner', email: 'admin@aioffice.local', avatar_color: '#f5b94a' });
  const [authChecked, setAuthChecked] = useState(true);
  const [tab, setTab] = useState('office');
  const [dashboard, setDashboard] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [chatEmpId, setChatEmpId] = useState(null);
  const [toast, setToast] = useState(null);

  function notify(msg, isErr = false) {
    setToast({ msg, isErr });
    setTimeout(() => setToast(null), 4200);
  }

  async function loadCoreData() {
    try {
      const [dRes, eRes] = await Promise.all([apiFetch('/dashboard'), apiFetch('/employees')]);
      setDashboard(dRes.data);
      setEmployees(eRes.data || []);
    } catch (err) {
      notify(err.message, true);
    }
  }

  // LOGIN DIKOMENTARI - langsung masuk tanpa login
  // useEffect(() => {
  //   apiFetch('/auth/me')
  //     .then((res) => {
  //       if (res.data?.csrf_token) setCsrfToken(res.data.csrf_token);
  //       if (res.data?.authenticated) {
  //         setUser(res.data.user);
  //       }
  //     })
  //     .catch(() => {})
  //     .finally(() => setAuthChecked(true));
  // }, []);

  useEffect(() => {
    // LOGIN DIKOMENTARI - langsung load data tanpa cek user
    loadCoreData();
  }, []);

  async function handleLogout() {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore
    }
    setUser(null);
  }

  if (!authChecked) {
    return (
      <div className="login-wrap">
        <div className="card">Memuat Kantor...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginView onSuccess={(u) => setUser(u)} />;
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div>
            <h1>Kantor — Studio Roni</h1>
            <small>Login sebagai {user.name} ({user.role})</small>
          </div>
        </div>
        <nav className="nav">
          {NAV_ITEMS.map(([key, label]) => (
            <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
          <button className="danger sm" onClick={handleLogout}>Logout</button>
        </nav>
      </header>

      {tab === 'office' && (
        <OfficeDashboard
          dashboard={dashboard}
          employees={employees}
          onRefresh={loadCoreData}
          onNavigate={setTab}
          onOpenChat={(empId) => {
            setChatEmpId(empId);
            setTab('chat');
          }}
          notify={notify}
        />
      )}

      {tab === 'chat' && (
        <ChatView employees={employees} initialEmployeeId={chatEmpId} onRefresh={loadCoreData} notify={notify} />
      )}

      {tab === 'settings' && (
        <WorkspaceApprovalsView mode="settings" onRefresh={loadCoreData} notify={notify} />
      )}

      {toast && <div className={`toast ${toast.isErr ? 'err' : ''}`}>{toast.msg}</div>}
    </div>
  );
}
