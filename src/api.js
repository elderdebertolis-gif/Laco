import { createClient } from '@supabase/supabase-js';

const apiOrigin = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const localDevMode = import.meta.env.VITE_LOCAL_MODE === 'true';
const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseKey = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();

export const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
        storage: window.sessionStorage,
      },
    })
  : null;

export const apiUrl = path => `${apiOrigin}/api${path}`;

export async function authenticatedFetch(path, options = {}) {
  if (localDevMode) return fetch(apiUrl(path), options);
  if (!supabase) throw new Error('O acesso seguro ainda não foi configurado.');
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Entre novamente para continuar.');

  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${data.session.access_token}`);
  const response = await fetch(apiUrl(path), { ...options, headers });
  if (response.status === 401) await supabase.auth.signOut({ scope: 'local' });
  return response;
}

export async function publicApiFetch(path, options = {}) {
  return fetch(apiUrl(path), options);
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
