import { auth } from './firebase';

const BUSINESS_STORAGE_KEY = 'bizora_active_business_id';

export function getStoredBusinessId() {
  try {
    return window.localStorage.getItem(BUSINESS_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredBusinessId(id) {
  try {
    if (id) window.localStorage.setItem(BUSINESS_STORAGE_KEY, id);
    else window.localStorage.removeItem(BUSINESS_STORAGE_KEY);
  } catch {}
}

/**
 * Sends an authenticated API request with Firebase ID token (`Authorization: Bearer <token>`)
 * and optional `X-Business-Id` header. Throws an Error with `.status` and `.code` on non-2xx.
 */
/** POSTs a question and yields each server-sent event as an object. */
export async function* apiStream(path, body, signal) {
  const token = auth?.currentUser ? await auth.currentUser.getIdToken(false) : '';
  const businessId = getStoredBusinessId();
  const res = await fetch(path, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(businessId ? { 'X-Business-Id': businessId } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null);
    throw Object.assign(new Error(data?.message || `Request failed (${res.status})`), { status: res.status });
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buf += decoder.decode(value, { stream: true });
    let cut;
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const line = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      if (line.startsWith('data: ')) yield JSON.parse(line.slice(6));
    }
  }
}

export async function apiDownload(path, filename) {
  let token = '';
  if (auth?.currentUser) {
    token = await auth.currentUser.getIdToken(false);
  }
  const businessId = getStoredBusinessId();
  const headers = { Accept: 'text/csv, application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (businessId) headers['X-Business-Id'] = businessId;

  const res = await fetch(path, { headers });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const err = new Error(data?.message || `Download failed (${res.status})`);
    err.status = res.status;
    err.code = data?.error || 'DOWNLOAD_FAILED';
    throw err;
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function apiFetch(path, options = {}) {
  const { forceRefreshToken = false, businessId, headers = {}, body, ...rest } = options;

  let token = '';
  if (auth?.currentUser) {
    token = await auth.currentUser.getIdToken(forceRefreshToken);
  }

  const resolvedBusinessId = businessId !== undefined ? businessId : getStoredBusinessId();
  const reqHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }
  if (resolvedBusinessId) {
    reqHeaders['X-Business-Id'] = resolvedBusinessId;
  }

  const res = await fetch(path, {
    ...rest,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  }

  if (!res.ok) {
    const err = new Error(data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.error || 'REQUEST_FAILED';
    err.data = data;
    throw err;
  }

  return data;
}
