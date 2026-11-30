export interface ApiResponse<T = unknown> {
  ok: boolean;
  success?: boolean;
  message?: string;
  data?: T;
}

export async function apiFetch<T = unknown>(path: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  const headers = new Headers(options.headers || {});
  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const res = await fetch('/api' + path, { ...options, headers });
  const text = await res.text();
  let json: ApiResponse<T>;
  try { json = JSON.parse(text) as ApiResponse<T>; }
  catch { throw new Error(`Respons server tidak valid (${res.status})`); }
  if (!res.ok || json.success === false) throw new Error(json.message || `Request gagal (${res.status})`);
  return json;
}
