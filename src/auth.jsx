import React, { useEffect, useState } from 'react';
import { LockKeyhole, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { authenticatedFetch, supabase } from './api.js';

function AuthCard({ eyebrow, title, children, icon = ShieldCheck }) {
  const Icon = icon;
  return <main className="auth-page"><section className="auth-card">
    <div className="auth-brand"><span>laço</span><i>✦</i></div>
    <div className="auth-icon"><Icon size={20}/></div>
    <p className="eyebrow">{eyebrow}</p>
    <h1>{title}</h1>
    {children}
  </section></main>;
}

function LoginForm({ message = '' }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async event => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authError) setError('Não foi possível entrar. Confira o e-mail e a senha.');
    } catch {
      setError('Não foi possível conectar ao serviço de autenticação.');
    } finally {
      setBusy(false);
    }
  };

  return <AuthCard eyebrow="ESPAÇO PRIVADO" title="Acessem o planejamento de vocês" icon={LockKeyhole}>
    <p className="auth-description">Entre com um e-mail autorizado para continuar.</p>
    {(error || message) && <p className="auth-message" role="alert">{error || message}</p>}
    <form className="auth-form" onSubmit={submit}>
      <label>E-mail<input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required/></label>
      <label>Senha<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required/></label>
      <button className="primary" type="submit" disabled={busy}><LogIn size={16}/>{busy ? 'Verificando…' : 'Entrar'}</button>
    </form>
    <p className="auth-footnote"><ShieldCheck size={14}/>Acesso disponível apenas para as contas autorizadas.</p>
  </AuthCard>;
}

export function AuthGate({ children }) {
  const localMode = import.meta.env.VITE_LOCAL_MODE === 'true';
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);
  const [gate, setGate] = useState('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (localMode) { setReady(true); setGate('local'); return; }
    if (!supabase) { setReady(true); setGate('unconfigured'); return; }
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setReady(true);
    }).catch(() => {
      if (!active) return;
      setMessage('Não foi possível consultar a sessão. Recarregue a página e tente novamente.');
      setReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setMessage('');
        setSession(nextSession);
      }
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [localMode]);

  useEffect(() => {
    if (!ready || !supabase) return;
    if (!session) { setGate('signed-out'); return; }
    let active = true;
    setGate('checking');
    authenticatedFetch('/session').then(async response => {
      if (response.ok) {
        if (active) setGate('allowed');
        return;
      }
      const payload = await response.json().catch(() => ({}));
      if (active) {
        setMessage(response.status === 403
          ? 'Esta conta não está autorizada a acessar o espaço.'
          : payload.error || 'Não foi possível validar o acesso. Tente novamente.');
        setGate('blocked');
      }
    }).catch(() => {
      if (active) {
        setMessage('Não foi possível validar o acesso. Confira a conexão e tente novamente.');
        setGate('blocked');
      }
    });
    return () => { active = false; };
  }, [ready, session]);

  const signOut = async () => { await supabase?.auth.signOut({ scope: 'local' }); };
  if (gate === 'local') return React.cloneElement(children, { onSignOut: null, localMode: true });
  if (!ready || gate === 'loading' || gate === 'checking') return <main className="auth-page"><div className="auth-loading"><div className="brand-mark">laço<i>✦</i></div><p>Verificando o acesso seguro…</p></div></main>;
  if (gate === 'unconfigured') return <AuthCard eyebrow="CONFIGURAÇÃO NECESSÁRIA" title="O acesso seguro ainda não está conectado" icon={LockKeyhole}>
    <p className="auth-description">Configure a URL e a chave pública do Supabase no ambiente do frontend. O planejamento permanece bloqueado até a autenticação ser configurada.</p>
  </AuthCard>;
  if (gate === 'signed-out') return <LoginForm message={message}/>;
  if (gate === 'blocked') return <AuthCard eyebrow="ACESSO BLOQUEADO" title="Não foi possível abrir este espaço" icon={LockKeyhole}>
    <p className="auth-message" role="alert">{message || 'A conta não foi autorizada.'}</p>
    <button className="primary auth-retry" onClick={signOut}><LogOut size={16}/>Sair e tentar outra conta</button>
  </AuthCard>;
  return React.cloneElement(children, { onSignOut: signOut });
}
