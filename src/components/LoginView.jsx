import React, { useState } from 'react';
import { apiFetch, setCsrfToken } from '../api/client';

export default function LoginView({ onSuccess }) {
  const [email, setEmail] = useState('admin@aioffice.local');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setCsrfToken(res.data.csrf_token);
      onSuccess(res.data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="card login-card" onSubmit={handleSubmit}>
        <div className="brand" style={{ marginBottom: 14 }}>
          <div>
            <h1>Kantor AI — Studio Roni</h1>
            <small>Masuk untuk mengelola AI Manager &amp; AI Employees</small>
          </div>
        </div>
        {error && (
          <div className="badge err" style={{ display: 'block', marginBottom: 10, padding: '8px 10px', borderRadius: 10 }}>
            {error}
          </div>
        )}
        <label className="hint">Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="admin@aioffice.local"
          required
          style={{ marginTop: 4, marginBottom: 10 }}
        />
        <label className="hint">Password</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Masukkan password"
          required
          style={{ marginTop: 4, marginBottom: 14 }}
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Memverifikasi...' : 'Masuk ke Kantor AI'}
        </button>
      </form>
    </div>
  );
}
