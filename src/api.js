const apiOrigin = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const sessionKey = 'laco.auth.session';

export const apiUrl = path => `${apiOrigin}/api${path}`;
export const getSessionToken = () => window.sessionStorage.getItem(sessionKey);
const clearSession = () => window.sessionStorage.removeItem(sessionKey);

export async function publicApiFetch(path, options = {}) {
  return fetch(apiUrl(path), options);
}

export async function signIn(email, password) {
  return sendCredentials('/auth/login', { email, password });
}

export async function createFirstUser(name, email, password) {
  return sendCredentials('/auth/setup', { name, email, password });
}

export const registerSpace = (name,email,password,spaceName) =>
  sendCredentials('/auth/register',{name,email,password,spaceName});
export const acceptInvite = (token,name,password) =>
  sendCredentials('/auth/accept-invite',{token,name,password});

export async function switchSpace(tenantId) {
  const response=await authenticatedFetch('/auth/switch',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tenantId}),
  });
  const payload=await response.json();
  if(!response.ok)throw new Error(payload.error||'Não foi possível trocar de espaço.');
  window.sessionStorage.setItem(sessionKey,payload.token);
  return payload.user;
}

async function sendCredentials(path, credentials) {
  const response = await publicApiFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Não foi possível entrar.');
  window.sessionStorage.setItem(sessionKey, payload.token);
  return payload.user;
}

export async function authenticatedFetch(path, options = {}) {
  const token = getSessionToken();
  if (!token) throw new Error('Entre novamente para continuar.');
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(apiUrl(path), { ...options, headers });
  if (response.status === 401) {
    clearSession();
    window.dispatchEvent(new Event('laco:auth-expired'));
  }
  return response;
}

export function authenticatedUpload(path, file, { onProgress, onTransferred, signal } = {}) {
  const token = getSessionToken();
  if (!token) return Promise.reject(new Error('Entre novamente para continuar.'));
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    const finish = () => signal?.removeEventListener('abort', abort);
    xhr.open('POST', apiUrl(path));
    xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) onProgress?.(event.loaded, event.total);
    };
    xhr.upload.onload = () => onTransferred?.();
    xhr.onload = () => {
      finish();
      if (xhr.status === 401) {
        clearSession();
        window.dispatchEvent(new Event('laco:auth-expired'));
      }
      let result = {};
      try { result = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(result);
      else reject(new Error(result.error || 'Falha ao enviar foto.'));
    };
    xhr.onerror = () => { finish(); reject(new Error('Falha de conexão ao enviar a foto.')); };
    xhr.onabort = () => { finish(); reject(new Error('Envio interrompido.')); };
    if (signal?.aborted) { reject(new Error('Envio interrompido.')); return; }
    signal?.addEventListener('abort', abort, { once: true });
    xhr.send(file);
  });
}

export async function signOut() {
  try {
    if (getSessionToken()) await authenticatedFetch('/auth/logout', { method: 'POST' });
  } finally {
    clearSession();
  }
}

export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await authenticatedFetch(path, { ...options, headers });
  if (!response.ok) {
    let reason = 'Falha ao acessar o servidor.';
    try { reason = (await response.json()).error || reason; } catch {}
    throw new Error(reason);
  }
  return response.status === 204 ? null : response.json();
}

export async function downloadPrivateFile(path, fileName) {
  const response = await authenticatedFetch(path);
  if (!response.ok) {
    let reason = 'Não foi possível baixar o documento.';
    try { reason = (await response.json()).error || reason; } catch {}
    throw new Error(reason);
  }
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
