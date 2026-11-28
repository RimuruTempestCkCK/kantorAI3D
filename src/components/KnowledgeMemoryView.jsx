import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';

export default function KnowledgeMemoryView({ notify }) {
  const [memories, setMemories] = useState([]);
  const [docs, setDocs] = useState([]);
  const [memForm, setMemForm] = useState({ category: 'company', title: '', content: '' });
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('General');
  const [docDesc, setDocDesc] = useState('');
  const [file, setFile] = useState(null);
  const [searchDoc, setSearchDoc] = useState('');
  const [selectedDoc, setSelectedDoc] = useState(null);

  async function loadAll() {
    try {
      const [mRes, kRes] = await Promise.all([
        apiFetch('/memories'),
        apiFetch('/knowledge' + (searchDoc ? `?q=${encodeURIComponent(searchDoc)}` : '')),
      ]);
      setMemories(mRes.data || []);
      setDocs(kRes.data || []);
    } catch (err) {
      notify(err.message, true);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleAddMemory(e) {
    e.preventDefault();
    try {
      await apiFetch('/memories', { method: 'POST', body: JSON.stringify(memForm) });
      setMemForm({ category: 'company', title: '', content: '' });
      notify('Memori AI disimpan.');
      loadAll();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleDeleteMemory(id) {
    try {
      await apiFetch(`/memories/${id}`, { method: 'DELETE' });
      loadAll();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleUploadDoc(e) {
    e.preventDefault();
    if (!file) return notify('Pilih file terlebih dahulu.', true);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', docTitle || file.name);
    fd.append('category', docCategory);
    fd.append('description', docDesc);

    try {
      await apiFetch('/knowledge/upload', { method: 'POST', body: fd });
      setDocTitle('');
      setDocDesc('');
      setFile(null);
      notify('Dokumen Knowledge Base berhasil diunggah.');
      loadAll();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleViewDoc(id) {
    try {
      const res = await apiFetch(`/knowledge/${id}`);
      setSelectedDoc(res.data);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleDeleteDoc(id) {
    if (!window.confirm('Hapus dokumen ini?')) return;
    try {
      await apiFetch(`/knowledge/${id}`, { method: 'DELETE' });
      notify('Dokumen dihapus.');
      loadAll();
    } catch (err) {
      notify(err.message, true);
    }
  }

  return (
    <div className="grid-2">
      {/* AI Memory */}
      <div className="card">
        <h2>AI Memory (Konteks Persisten)</h2>
        <form onSubmit={handleAddMemory} style={{ marginBottom: 12 }}>
          <div className="row" style={{ marginTop: 0 }}>
            <select value={memForm.category} onChange={(e) => setMemForm({ ...memForm, category: e.target.value })}>
              <option value="company">Informasi Perusahaan</option>
              <option value="preference">Preferensi Pemilik</option>
              <option value="instruction">Instruksi Khusus</option>
              <option value="project">Konteks Proyek</option>
            </select>
            <input
              value={memForm.title}
              onChange={(e) => setMemForm({ ...memForm, title: e.target.value })}
              placeholder="Judul memori"
              required
            />
          </div>
          <textarea
            value={memForm.content}
            onChange={(e) => setMemForm({ ...memForm, content: e.target.value })}
            placeholder="Isi memori yang akan diingat AI..."
            style={{ marginTop: 8 }}
            required
          />
          <div className="row">
            <button type="submit">Simpan Memori</button>
          </div>
        </form>

        <div className="list" style={{ maxHeight: 340 }}>
          {memories.map((m) => (
            <div key={m.id} className="item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span><span className="badge">{m.category}</span> <b>{m.title}</b></span>
                <button className="danger sm" onClick={() => handleDeleteMemory(m.id)}>Hapus</button>
              </div>
              <span className="hint">{m.content}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Knowledge Base */}
      <div className="card">
        <h2>Knowledge Base (Dokumen Aman)</h2>
        <form onSubmit={handleUploadDoc} style={{ marginBottom: 12 }}>
          <div className="row" style={{ marginTop: 0 }}>
            <input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Judul dokumen" />
            <input value={docCategory} onChange={(e) => setDocCategory(e.target.value)} placeholder="Kategori" />
          </div>
          <input
            value={docDesc}
            onChange={(e) => setDocDesc(e.target.value)}
            placeholder="Deskripsi singkat"
            style={{ marginTop: 8 }}
          />
          <div className="row">
            <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} accept=".txt,.md,.json,.csv,.html,.xml,.log,.pdf" />
            <button type="submit" className="auto">Upload</button>
          </div>
        </form>

        <div className="row" style={{ marginBottom: 10 }}>
          <input
            value={searchDoc}
            onChange={(e) => setSearchDoc(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadAll()}
            placeholder="Cari dokumen..."
          />
          <button className="ghost auto" onClick={loadAll}>Cari</button>
        </div>

        <div className="list" style={{ maxHeight: 280 }}>
          {docs.map((d) => (
            <div key={d.id} className="item" style={{ justifyContent: 'space-between' }}>
              <div>
                <b>{d.title}</b> <span className="badge">{d.category}</span>
                <div className="hint">{d.original_filename} · {Math.round((d.file_size || 0) / 1024)} KB</div>
              </div>
              <div className="row" style={{ marginTop: 0, flex: 'none' }}>
                <button className="ghost sm" onClick={() => handleViewDoc(d.id)}>Lihat</button>
                <button className="danger sm" onClick={() => handleDeleteDoc(d.id)}>Hapus</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {selectedDoc && (
        <div className="modal-backdrop" onClick={() => setSelectedDoc(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0 }}>{selectedDoc.title}</h2>
              <button className="ghost sm" onClick={() => setSelectedDoc(null)}>Tutup</button>
            </div>
            <p className="hint">{selectedDoc.description || 'Tidak ada deskripsi'}</p>
            <pre className="code">{selectedDoc.extracted_text || '(Teks tidak diekstrak untuk format biner ini)'}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
