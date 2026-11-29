import React, { useEffect, useState } from 'react';
import { apiFetch } from './api/client';
import OfficeDashboard from './components/OfficeDashboard';

export default function App() {
  const [dashboard, setDashboard] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [toast, setToast]         = useState(null);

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
      <OfficeDashboard
        dashboard={dashboard}
        employees={employees}
        onRefresh={loadCoreData}
        notify={notify}
      />
      {toast && <div className={`toast ${toast.isErr ? 'err' : ''}`}>{toast.msg}</div>}
    </div>
  );
}
