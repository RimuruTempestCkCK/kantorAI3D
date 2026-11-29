export async function apiFetch(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch('/api' + path, {
    ...options,
    headers,
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Respons server tidak valid (${res.status})`);
  }

  if (!res.ok || json.success === false) {
    throw new Error(json.message || `Request gagal (${res.status})`);
  }

  return json;
}
