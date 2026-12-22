import { auth } from './firebase';

const BUSINESS_STORAGE_KEY = 'bizora_active_business_id';

export function getStoredBusinessId() {
  try {
    return window.sessionStorage.getItem(BUSINESS_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredBusinessId(id) {
  try {
    if (id) window.sessionStorage.setItem(BUSINESS_STORAGE_KEY, id);
    else window.sessionStorage.removeItem(BUSINESS_STORAGE_KEY);
  } catch {}
}

/**
 * Sends an authenticated API request with Firebase ID token (`Authorization: Bearer <token>`)
 * and optional `X-Business-Id` header. Throws an Error with `.status` and `.code` on non-2xx.
 */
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
