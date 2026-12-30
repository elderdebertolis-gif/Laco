import React, { useEffect, useState } from 'react';
import { LockKeyhole, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { acceptInvite, authenticatedFetch, createFirstUser, getSessionToken, publicApiFetch, registerSpace, signIn, signOut, switchSpace } from './api.js';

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

function LoginForm({ message = '', onLogin, onRegister }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async event => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await signIn(email.trim(), password);
      onLogin(user);
    } catch (error) {
      setError(error.message || 'Não foi possível entrar.');
    } finally {
      setBusy(false);
    }
  };

  return <AuthCard eyebrow="ESPAÇO PRIVADO" title="Acessem o planejamento de vocês" icon={LockKeyhole}>
    <p className="auth-description">Entre com a conta cadastrada para este espaço.</p>
    {(error || message) && <p className="auth-message" role="alert">{error || message}</p>}
    <form className="auth-form" onSubmit={submit}>
      <label>E-mail<input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required/></label>
      <label>Senha<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required/></label>
      <button className="primary" type="submit" disabled={busy}><LogIn size={16}/>{busy ? 'Verificando…' : 'Entrar'}</button>
    </form>
    <p className="auth-footnote"><ShieldCheck size={14}/>Cada casamento tem um espaço privado.</p>
    <button className="auth-link" type="button" onClick={onRegister}>Criar espaço para um casamento</button>
  </AuthCard>;
}

function SpaceForm({ inviteToken, onCreated, onBack }) {
  const [name,setName]=useState(''),[email,setEmail]=useState(''),[spaceName,setSpaceName]=useState('');
  const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const submit=async event=>{
    event.preventDefault();setError('');
    if(password!==confirm){setError('As senhas não conferem.');return}
    setBusy(true);
    try{
      const user=inviteToken?await acceptInvite(inviteToken,name.trim(),password):await registerSpace(name.trim(),email.trim(),password,spaceName.trim());
      if(inviteToken)window.history.replaceState({},'',window.location.pathname);
      onCreated(user);
    }catch(reason){setError(reason.message)}finally{setBusy(false)}
  };
  return <AuthCard eyebrow={inviteToken?'CONVITE':'NOVO ESPAÇO'} title={inviteToken?'Aceitar convite':'Crie seu espaço'} icon={LockKeyhole}>
    <p className="auth-description">{inviteToken?'Use a senha da sua conta existente ou crie uma conta para entrar no casamento.':'Seu casamento terá dados e acessos separados dos demais.'}</p>
    {error&&<p className="auth-message" role="alert">{error}</p>}
    <form className="auth-form" onSubmit={submit}>
      <label>Seu nome<input value={name} onChange={e=>setName(e.target.value)} maxLength={100} required={!inviteToken}/></label>
      {!inviteToken&&<><label>E-mail<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
        <label>Nome do casamento<input placeholder="Ex. Ana e Bruno" value={spaceName} onChange={e=>setSpaceName(e.target.value)} maxLength={120} required/></label></>}
      <label>Senha<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} maxLength={128} required/><small className="auth-hint">Use pelo menos 12 caracteres.</small></label>
      <label>Repita a senha<input type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required/></label>
      <button className="primary" disabled={busy}>{busy?'Aguarde…':inviteToken?'Entrar no espaço':'Criar espaço'}</button>
    </form>
    <button className="auth-link" type="button" onClick={onBack}>Voltar ao login</button>
  </AuthCard>;
}

function FirstUserForm({ onCreated }) {
  const [name,setName]=useState('Elder Debertolis');
  const [email,setEmail]=useState('elder.debertolis@gmail.com');
  const [password,setPassword]=useState('');
  const [confirm,setConfirm]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const submit=async event=>{
    event.preventDefault();
    setError('');
    if(password!==confirm){setError('As senhas não conferem.');return}
    setBusy(true);
    try{onCreated(await createFirstUser(name.trim(),email.trim(),password))}
    catch(reason){setError(reason.message||'Não foi possível criar a conta.')}
    finally{setBusy(false)}
  };
  return <AuthCard eyebrow="PRIMEIRO ACESSO LOCAL" title="Crie a conta de vocês" icon={LockKeyhole}>
    <p className="auth-description">Esta configuração aparece somente uma vez e apenas neste computador. O primeiro usuário recebe perfil de administrador.</p>
    {error&&<p className="auth-message" role="alert">{error}</p>}
    <form className="auth-form" onSubmit={submit}>
      <label>Nome<input value={name} onChange={event=>setName(event.target.value)} maxLength={100} required/></label>
      <label>E-mail<input type="email" autoComplete="username" value={email} onChange={event=>setEmail(event.target.value)} required/></label>
      <label>Senha<input type="password" autoComplete="new-password" value={password} onChange={event=>setPassword(event.target.value)} minLength={12} maxLength={128} required/><small className="auth-hint">Use pelo menos 12 caracteres.</small></label>
      <label>Repita a senha<input type="password" autoComplete="new-password" value={confirm} onChange={event=>setConfirm(event.target.value)} minLength={12} maxLength={128} required/></label>
      <button className="primary" type="submit" disabled={busy}><ShieldCheck size={16}/>{busy?'Criando conta…':'Criar conta privada'}</button>
    </form>
    <p className="auth-footnote"><ShieldCheck size={14}/>O cadastro público fica desativado após esta conta.</p>
  </AuthCard>;
}

export function AuthGate({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [gate, setGate] = useState('loading');
  const [canSetup,setCanSetup]=useState(false);
  const [message, setMessage] = useState('');
  const [inviteToken,setInviteToken]=useState(()=>new URLSearchParams(window.location.search).get('convite'));
  const [register,setRegister]=useState(false);

  useEffect(() => {
    let active = true;
    const expired = () => {
      setSession(null);
      setUser(null);
      setGate('signed-out');
      setMessage('Sua sessão expirou. Entre novamente.');
    };
    window.addEventListener('laco:auth-expired', expired);
    (async () => {
      if (getSessionToken()) {
        setSession(true);
        setReady(true);
        return;
      }
      try {
        const response = await publicApiFetch('/auth/status');
        if (!response.ok) throw new Error('Não foi possível consultar a configuração de acesso.');
        const status = await response.json();
        if (active) {
          setCanSetup(Boolean(status.canSetup));
          setGate('signed-out');
        }
      } catch {
        if (active) {
          setMessage('Não foi possível conectar ao servidor.');
          setGate('blocked');
        }
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => { active = false; window.removeEventListener('laco:auth-expired', expired); };
  }, []);

  useEffect(() => {
    if (!ready || !session) return;
    let active = true;
    setGate('checking');
    authenticatedFetch('/auth/session').then(async response => {
      if (response.ok) {
        const payload = await response.json();
        if (active) { setUser(payload); setGate('allowed'); }
        return;
      }
      const payload = await response.json().catch(() => ({}));
      if (active) {
        setMessage(payload.error || 'Não foi possível validar o acesso. Tente novamente.');
        setGate(response.status === 401 ? 'signed-out' : 'blocked');
      }
    }).catch(() => {
      if (active) {
        setMessage('Não foi possível validar o acesso. Confira a conexão e tente novamente.');
        setGate('blocked');
      }
    });
    return () => { active = false; };
  }, [ready, session]);

  useEffect(()=>{
    const refreshProfile=()=>authenticatedFetch('/auth/session').then(async response=>{
      if(response.ok)setUser(await response.json());
    }).catch(()=>{});
    window.addEventListener('laco:profile-updated',refreshProfile);
    window.addEventListener('focus',refreshProfile);
    return ()=>{window.removeEventListener('laco:profile-updated',refreshProfile);window.removeEventListener('focus',refreshProfile)};
  },[]);

  const handleLogin = nextUser => { setMessage(''); setInviteToken(null); setRegister(false); setUser(nextUser); setSession(true); };
  const handleSwitch=async tenantId=>{
    const nextUser=await switchSpace(tenantId);
    setUser(nextUser);
  };
  const handleSignOut = async () => {
    await signOut().catch(() => {});
    setSession(null);
    setUser(null);
    setMessage('');
    setGate('signed-out');
  };
  if (!ready || gate === 'loading' || gate === 'checking') return <main className="auth-page"><div className="auth-loading"><div className="brand-mark">laço<i>✦</i></div><p>Verificando o acesso seguro…</p></div></main>;
  if(inviteToken)return <SpaceForm inviteToken={inviteToken} onCreated={handleLogin} onBack={()=>{setInviteToken(null);window.history.replaceState({},'',window.location.pathname)}}/>;
  if (gate === 'first-setup'&&canSetup) return <FirstUserForm onCreated={handleLogin}/>;
  if (gate === 'unconfigured') return <AuthCard eyebrow="CONFIGURAÇÃO NECESSÁRIA" title="O acesso seguro ainda não está conectado" icon={LockKeyhole}>
    <p className="auth-description">Crie a primeira conta configurando INITIAL_ADMIN_EMAIL e INITIAL_ADMIN_PASSWORD no ambiente do servidor. O login usa o Node e o PostgreSQL do app; não precisa de projeto Supabase.</p>
  </AuthCard>;
  if (gate === 'signed-out'&&(register||inviteToken)) return <SpaceForm inviteToken={inviteToken} onCreated={handleLogin} onBack={()=>{setRegister(false);setInviteToken(null);window.history.replaceState({},'',window.location.pathname)}}/>;
  if (gate === 'signed-out') return <LoginForm message={message} onLogin={handleLogin} onRegister={()=>setRegister(true)}/>;
  if (gate === 'blocked') return <AuthCard eyebrow="ACESSO BLOQUEADO" title="Não foi possível abrir este espaço" icon={LockKeyhole}>
    <p className="auth-message" role="alert">{message || 'A conta não foi autorizada.'}</p>
    <button className="primary auth-retry" onClick={handleSignOut}><LogOut size={16}/>Sair e tentar outra conta</button>
  </AuthCard>;
  return React.cloneElement(children, { key:user?.tenantId, onSignOut: handleSignOut, signedInUser:user, onSwitchSpace:handleSwitch });
}
