import React, { useEffect, useState } from 'react';
import { apiFetch } from './api/client';
import OfficeDashboard from './components/OfficeDashboard';
import ChatView from './components/ChatView';
import WorkspaceApprovalsView from './components/WorkspaceApprovalsView';

const NAV_ITEMS = [
  ['office',   '🏢 Kantor'],
  ['chat',     '💬 Chat'],
  ['settings', '⚙ Settings'],
];

export default function App() {
  const [tab, setTab]           = useState('office');
  const [dashboard, setDashboard] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [chatEmpId, setChatEmpId] = useState(null);
  const [toast, setToast]       = useState(null);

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

  useEffect(() => { loadCoreData(); }, []);

  return (
    <div className="shell">

      {tab === 'office' && (
        <OfficeDashboard
          dashboard={dashboard}
          employees={employees}
          onRefresh={loadCoreData}
          onNavigate={setTab}
          onOpenChat={(id) => { setChatEmpId(id); setTab('chat'); }}
          notify={notify}
        />
      )}

      {tab === 'chat' && (
        <ChatView employees={employees} initialEmployeeId={chatEmpId} onRefresh={loadCoreData} notify={notify} />
      )}

      {tab === 'settings' && (
        <WorkspaceApprovalsView mode="settings" onRefresh={loadCoreData} notify={notify} />
      )}

      {/* Nav bar di bawah konten */}
      <nav className="bottom-nav">
        {NAV_ITEMS.map(([key, label]) => (
          <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </nav>

      {toast && <div className={`toast ${toast.isErr ? 'err' : ''}`}>{toast.msg}</div>}
    </div>
  );
}
