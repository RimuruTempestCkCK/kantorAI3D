import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../api/client';

export const FALLBACK_GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
  { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro' },
  { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash Lite' },
  { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash' },
  { id: 'gemini-flash-latest', name: 'Gemini Flash Latest' },
  { id: 'gemini-pro-latest', name: 'Gemini Pro Latest' },
];

export function useGeminiModels() {
  const [models, setModels] = useState(FALLBACK_GEMINI_MODELS);
  const [source, setSource] = useState('preset');
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/settings/models');
      const list = res.data?.models;
      if (Array.isArray(list) && list.length > 0) {
        setModels(list);
      }
      if (res.data?.source) {
        setSource(res.data.source);
      }
    } catch {
      // Keep fallback models
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { models, source, loading, reload };
}

export default function ModelSelector({
  value,
  models = FALLBACK_GEMINI_MODELS,
  onChange,
  disabled = false,
  compact = false,
  ariaLabel = 'Pilih Model Gemini',
}) {
  const current = value || '';
  const inList = models.some((m) => m.id === current);
  const [customMode, setCustomMode] = useState(false);
  const [customInput, setCustomInput] = useState(current);

  useEffect(() => {
    setCustomInput(current);
    setCustomMode(false);
  }, [current]);

  function handleSelectChange(e) {
    const val = e.target.value;
    if (val === '__custom__') {
      setCustomInput(current);
      setCustomMode(true);
      return;
    }
    setCustomMode(false);
    if (val !== current) {
      onChange(val);
    }
  }

  function commitCustom() {
    const trimmed = customInput.trim();
    if (!trimmed) return;
    setCustomMode(false);
    if (trimmed !== current) {
      onChange(trimmed);
    }
  }

  if (customMode) {
    return (
      <div className="row" style={{ marginTop: 0, gap: 6 }}>
        <input
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitCustom();
            } else if (e.key === 'Escape') {
              setCustomMode(false);
            }
          }}
          placeholder="Nama model, misal: gemini-2.5-pro"
          disabled={disabled}
          aria-label={ariaLabel}
          style={compact ? { padding: '4px 8px', fontSize: 12 } : undefined}
        />
        <button
          type="button"
          className="sm auto"
          onClick={commitCustom}
          disabled={disabled || !customInput.trim()}
        >
          Pakai
        </button>
        <button
          type="button"
          className="ghost sm auto"
          onClick={() => setCustomMode(false)}
          disabled={disabled}
        >
          Batal
        </button>
      </div>
    );
  }

  return (
    <select
      value={current}
      onChange={handleSelectChange}
      disabled={disabled}
      aria-label={ariaLabel}
      style={compact ? { width: 'auto', padding: '4px 8px', fontSize: 12 } : undefined}
    >
      {!inList && current !== '' && (
        <option value={current}>{current} (Custom)</option>
      )}
      {models.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name && m.name !== m.id ? `${m.name} (${m.id})` : m.id}
        </option>
      ))}
      <option value="__custom__">+ Tulis Model Custom...</option>
    </select>
  );
}
