import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarDays, Check, CheckCheck, ChevronRight, CircleHelp, ClipboardList, Heart, LayoutDashboard, ListChecks, LogOut, Menu, Plus, Search, Users, Wallet, Armchair, Store, X, Trash2, Utensils, CalendarClock, CircleDollarSign, Download, Printer, Clock3, FileText, GitBranch, UserRound, CreditCard } from 'lucide-react';
import './app.css';
import './agenda.css';
import './finance.css';
import './planning.css';
import './readability.css';
import './auth.css';
import { AuthGate } from './auth.jsx';
import { api } from './api.js';
import { DecisionsPage, DocumentsPage, PaymentsPanel, RsvpPage, TimelinePage } from './planning.jsx';
import { UsersPage } from './users.jsx';
import { PaymentPlanModal } from './finance-plan.jsx';
import './finance-plan.css';
import './responsive.css';
import './budget-layout.css';
import './documents.css';

const money = value => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 });
const formatDate = value => new Date(`${String(value).slice(0,10)}T12:00:00`).toLocaleDateString('pt-BR', { day:'2-digit', month:'short', year:'numeric' });
const today = () => new Date().toISOString().slice(0,10);
const taskPhases = ['De 10 a 12 meses','De 7 a 9 meses','De 4 a 6 meses','De 2 a 3 meses','Último mês','2 Semanas','Última semana','Último dia','Depois do casamento'];
const taskCategories = ['Planejamento','Orçamento','Convidados','Cerimônia','Recepção','Fotografia e vídeo','Música','Convites','Lua de mel','Trajes e acessórios','Trâmites de casamento','Flores e decoração','Detalhes do casamento','Alianças','Lista de presentes','Transporte','Beleza e saúde','Fornecedores'];
const viewAreas={tasks:'tasks',guests:'guests',budget:'finance',vendors:'finance',tables:'tables',timeline:'timeline',decisions:'decisions',documents:'documents'};
const providerCategories = ['Assessoria e cerimonialista','Espaço da cerimônia ou recepção','Buffet, bolo e doces','Celebrante','Fotografia e vídeo','Música','Flores e decoração','Convites','Lua de mel','Trajes e acessórios','Alianças','Transporte','Beleza e saúde','Lembrancinhas','Hospedagem','Outros'];
const budgetCategories = [...new Set([...providerCategories,'Cartório e documentação','Bolo e doces','Presentes e lembranças'])];
const phaseMonthsBefore = {'De 10 a 12 meses':10,'De 7 a 9 meses':7,'De 4 a 6 meses':4,'De 2 a 3 meses':2};
const phaseDateLabel = (phase,eventDate) => {
  if(!eventDate)return 'Defina a data do casamento';
  const [year,month,day]=String(eventDate).slice(0,10).split('-').map(Number);
  let date=new Date(Date.UTC(year,month-1,day));
  if(phaseMonthsBefore[phase]){
    const index=year*12+month-1-phaseMonthsBefore[phase], y=Math.floor(index/12), m=((index%12)+12)%12;
    date=new Date(Date.UTC(y,m,Math.min(day,new Date(Date.UTC(y,m+1,0)).getUTCDate())));
  }else{
    const offsets={'Último mês':-30,'2 Semanas':-14,'Última semana':-7,'Último dia':-1,'Depois do casamento':1};
    date.setUTCDate(date.getUTCDate()+(offsets[phase]||0));
  }
  const prefix=phase==='Depois do casamento'?'Depois de ':'Antes de ';
  return `${prefix}${date.toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})}`;
};
function App({onSignOut,signedInUser,onSwitchSpace}){
  const [planOpen,setPlanOpen]=useState(false);
  const [data,setData]=useState(null),[view,setView]=useState('dashboard'),[modal,setModal]=useState(null),[toast,setToast]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[mobileMenu,setMobileMenu]=useState(false),[providerTask,setProviderTask]=useState(null),[providerPickerTask,setProviderPickerTask]=useState(null),[editingRecord,setEditingRecord]=useState(null);
  const [inviteFromTask,setInviteFromTask]=useState(false);
  const [taskSearch,setTaskSearch]=useState(''),[taskFilter,setTaskFilter]=useState('all'),[taskPhaseFilter,setTaskPhaseFilter]=useState('all'),[taskCategoryFilter,setTaskCategoryFilter]=useState('all'),[guestSearch,setGuestSearch]=useState(''),[guestFilter,setGuestFilter]=useState('all');
  const [settingsEdit,setSettingsEdit]=useState(null);
  const [mobileFilters,setMobileFilters]=useState(false);
  useEffect(()=>{
    if(!mobileMenu)return;
    const previous=document.body.style.overflow;
    document.body.style.overflow='hidden';
    const close=event=>{if(event.key==='Escape')setMobileMenu(false)};
    const desktop=window.matchMedia('(min-width: 951px)');
    const resize=()=>{if(desktop.matches)setMobileMenu(false)};
    window.addEventListener('keydown',close);desktop.addEventListener('change',resize);
    return ()=>{document.body.style.overflow=previous;window.removeEventListener('keydown',close);desktop.removeEventListener('change',resize)};
  },[mobileMenu]);
  const has=permission=>Boolean(signedInUser?.permissions?.includes(permission));
  const canView=id=>id==='dashboard'||(id==='users'?has('access.manage'):Boolean(viewAreas[id]&&has(viewAreas[id]+'.read')));
  useEffect(()=>{if(!canView(view))setView('dashboard')},[signedInUser,view]);
  const refresh=async()=>{setBusy(true);try{setData(await api('/bootstrap'));setError('');return true}catch(e){setError(e.message);return false}finally{setBusy(false)}};
  useEffect(()=>{refresh()},[]);
  const notify=message=>{setToast(message);setTimeout(()=>setToast(''),2300)};
  const mutate=async(path,method='POST',body)=>{try{await api(path,{method,body:body?JSON.stringify(body):undefined});await refresh();setModal(null);setSettingsEdit(null);setEditingRecord(null);setProviderTask(null);notify('Salvo com sucesso');return true}catch(e){setError(e.message);notify(e.message);return false}};
  const go=id=>{if(!canView(id))return;if(id!=='users')setInviteFromTask(false);setView(id);setMobileMenu(false);setProviderPickerTask(null);window.scrollTo({top:0,behavior:'smooth'})};
  const openPartnerInvite=()=>{if(!has('access.manage'))return;setInviteFromTask(true);go('users')};
  const refreshFromBrand=async()=>{
    go('dashboard');
    if(await refresh())notify('Painéis atualizados');
  };
  const tasks=data?.tasks||[],guests=data?.guests||[],expenses=data?.expenses||[],vendors=data?.vendors||[],tables=data?.tables||[],timeline=data?.timeline||[],payments=data?.payments||[],documents=data?.documents||[],decisions=data?.decisions||[],settings=data?.settings||{};
  const doneCount=tasks.filter(t=>t.done).length,taskPercent=tasks.length?Math.round(doneCount/tasks.length*100):0;
  const confirmedCount=guests.filter(g=>g.status==='confirmed').reduce((sum,g)=>sum+(g.plusOneName?.trim()?2:1),0);
  const budgetVendors=vendors.filter(v=>v.status!=='Em negociação'||Number(v.paidAmount||0)>0);
  const vendorContracted=budgetVendors.reduce((sum,v)=>sum+Number(v.contractAmount||0),0);
  const vendorPaid=budgetVendors.reduce((sum,v)=>sum+Number(v.paidAmount||0),0);
  const expenseTotal=expenses.reduce((sum,e)=>sum+Number(e.amount||0),0),expensePaid=expenses.reduce((sum,e)=>sum+Number(e.paid||0),0);
  const contractedTotal=vendorContracted+expenseTotal,paidTotal=vendorPaid+expensePaid;
  const dueTotal=budgetVendors.reduce((sum,v)=>sum+Math.max(0,Number(v.contractAmount||0)-Number(v.paidAmount||0)),0)+expenses.reduce((sum,e)=>sum+Math.max(0,Number(e.amount||0)-Number(e.paid||0)),0);
  const negotiatingVendors=vendors.filter(v=>v.status==='Em negociação'&&Number(v.paidAmount||0)===0);
  const negotiationTotal=negotiatingVendors.reduce((sum,v)=>sum+Number(v.contractAmount||0),0);
  const budgetItems=[...budgetVendors.map(v=>({key:`vendor-${v.id}`,id:v.id,name:v.name,category:v.category,amount:Number(v.contractAmount||0),paid:Number(v.paidAmount||0),status:v.status,type:'vendor'})),...expenses.map(e=>({key:`expense-${e.id}`,id:e.id,name:e.name,category:e.category,amount:Number(e.amount||0),paid:Number(e.paid||0),type:'expense'}))];
  const budgetGroups=[...new Set(budgetItems.map(item=>item.category||'Outros'))].sort((a,b)=>a.localeCompare(b,'pt-BR')).map(category=>({category,items:budgetItems.filter(item=>(item.category||'Outros')===category)}));
  const progress=Math.round((taskPercent+(guests.length?confirmedCount/guests.length*100:0)+Math.min(100,vendors.length*20))/3);
  const weddingDate=settings.weddingDate?new Date(`${String(settings.weddingDate).slice(0,10)}T12:00:00`):null;
  const daysLeft=weddingDate?Math.max(0,Math.ceil((weddingDate-new Date())/86400000)):null;
  const filteredTasks=tasks.filter(t=>t.title.toLowerCase().includes(taskSearch.toLowerCase())&&(taskFilter==='all'||(taskFilter==='done')===t.done)&&(taskPhaseFilter==='all'||t.phase===taskPhaseFilter)&&(taskCategoryFilter==='all'||(taskCategoryFilter==='Essenciais'?t.essential:t.category===taskCategoryFilter)));
  const categoryOptions=[...new Set(tasks.map(t=>t.category).filter(Boolean))].sort((a,b)=>taskCategories.indexOf(a)-taskCategories.indexOf(b)||a.localeCompare(b,'pt-BR'));
  const orderedTaskGroups=taskPhases.map(phase=>({phase,tasks:filteredTasks.filter(t=>t.phase===phase)})).filter(group=>group.tasks.length);
  const downloadTasks=()=>{const rows=[['Tarefa','Categoria','Prazo','Data','Status','Essencial'],...tasks.map(t=>[t.title,t.category,t.phase,t.date||'',t.done?'Completa':'Pendente',t.essential?'Sim':'Não'])];const csv='\uFEFF'+rows.map(row=>row.map(value=>`"${String(value).replaceAll('"','""')}"`).join(';')).join('\r\n');const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));link.download='agenda-de-tarefas.csv';link.click();URL.revokeObjectURL(link.href)};
  const nav=[['dashboard','Visão geral',LayoutDashboard],['tasks','Agenda de tarefas',ListChecks],['guests','Convidados',Users],['budget','Orçamento',Wallet],['tables','Mesas',Armchair],['timeline','Roteiro do dia',Clock3],['decisions','Decisões',GitBranch],['documents','Documentos',FileText]];
  if(has('access.manage'))nav.push(['users','Usuários e perfis',Users]);
  const add=(type)=>setModal(type);
  const editRecord=(type,record)=>{setProviderTask(null);setEditingRecord({type,record});setModal(type)};
  const createProviderForTask=task=>{setEditingRecord(null);setProviderTask(task);setModal('vendor')};
  const saveModal=async(type,values)=>{
    const body={...values};
    if(type==='expense'){body.amount=Number(body.amount||0);body.paid=Number(body.paid||0)}
    if(type==='guest')body.rsvpDeadline=body.rsvpDeadline||null;
    if(type==='task')body.date=body.date||null;
    if(type==='payment'){const [targetType,targetId]=String(body.target||'').split(':');delete body.target;body[`${targetType}Id`]=Number(targetId);body.amount=Number(body.amount||0)}
    if(type==='timeline')body.vendorId=body.vendorId?Number(body.vendorId):null;
    if(type==='expense'&&body.paid>body.amount){setError('O valor já pago não pode superar o valor total da despesa.');notify('Revise os valores da despesa');return}
    if(type==='vendor'&&Number(body.paidAmount||0)>Number(body.contractAmount||0)){setError('O valor já pago não pode superar o valor do contrato.');notify('Revise os valores do contrato');return}
    if(type==='table')body.seats=Number(body.seats);
    const resource=type==='table'?'tables':type==='guest'?'guests':type==='expense'?'expenses':type==='vendor'?'vendors':type==='timeline'?'timeline':type==='payment'?'payments':'tasks';
    if(editingRecord?.type===type)return mutate(`/${resource}/${editingRecord.record.id}`,'PATCH',body);
    if(type==='vendor'&&providerTask){
      try{await api(`/tasks/${providerTask.id}/provider`,{method:'POST',body:JSON.stringify(body)});await refresh();setModal(null);setProviderTask(null);setProviderPickerTask(null);notify('Fornecedor vinculado à tarefa')}catch(e){setError(e.message);notify(e.message)}
      return;
    }
    return mutate(`/${resource}`,'POST',body);
  };
  const remove=async(type,id)=>{if(!window.confirm('Excluir este registro?'))return;await mutate(`/${type}/${id}`,'DELETE')};
  const toggleTask=t=>mutate(`/tasks/${t.id}`,'PATCH',{done:!t.done});
  const changeGuest=(g,patch)=>mutate(`/guests/${g.id}`,'PATCH',patch);
  const guardReadOnly=event=>{
    if(!viewAreas[view]||has(viewAreas[view]+'.write'))return;
    const button=event.target.closest('button');
    if(button&&!button.closest('.agenda-filters,.agenda-actions,.document-download,.document-preview,.document-preview-dialog,.guest-copy-link,.task-budget-link,.decision-filters,.decision-filter-reset,.payment-filters,.payment-filter-reset,.task-action-link')){
      event.preventDefault();event.stopPropagation();
    }
  };

  if(!data&&!error)return <div className="loading"><div className="brand-mark">laço<i>✦</i></div><p>Preparando o espaço de vocês…</p></div>;
  return <div className="app-shell">
    <aside id="main-sidebar" className={`sidebar ${mobileMenu?'open':''}`}>
      <a className="brand" href="#inicio" title="Atualizar painéis" aria-label="Atualizar painéis e abrir visão geral" onClick={e=>{e.preventDefault();refreshFromBrand()}}><span>laço</span><i>✦</i></a>
      <button className="sidebar-close" onClick={()=>setMobileMenu(false)} aria-label="Fechar menu"><X size={22}/></button>
      <nav aria-label="Navegação principal"><p className="nav-label">PLANEJAMENTO</p>
        {nav.filter(([id])=>canView(id)).map(([id,label,Icon])=><button key={id} className={`nav-item ${view===id?'active':''}`} onClick={()=>go(id)}><Icon size={17}/>{label}{id==='tasks'&&tasks.length-doneCount>0&&<b>{tasks.length-doneCount}</b>}</button>)}
        {has('finance.read')&&<><p className="nav-label">PARCEIROS</p><button className={`nav-item ${view==='vendors'?'active':''}`} onClick={()=>go('vendors')}><Store size={17}/>Fornecedores</button></>}
      </nav>
      <div className="sidebar-tip"><span>✦</span><div><strong>Dica do dia</strong><p>Reserve os fornecedores mais disputados com antecedência.</p></div></div>
      <div className="profile"><div className="avatar"><Heart size={15}/></div><div><strong>{signedInUser?.name||signedInUser?.email||'Seu casamento'}</strong><small>{signedInUser?.profileName||'Planejamento'}</small></div></div>
      <div className="space-picker"><small>ESPAÇO DO CASAMENTO</small>
        {signedInUser?.spaces?.length>1?<select aria-label="Trocar espaço" value={signedInUser.tenantId} onChange={async e=>{try{await onSwitchSpace(e.target.value)}catch(reason){setError(reason.message)}}}>
          {signedInUser.spaces.map(space=><option key={space.id} value={space.id}>{space.name}</option>)}
        </select>:<strong>{signedInUser?.tenantName}</strong>}
      </div>
    </aside>
    {mobileMenu&&<button className="sidebar-scrim" onClick={()=>setMobileMenu(false)} aria-label="Fechar menu"/>}
    <main>
      <header className="topbar"><button className="menu-btn" onClick={()=>setMobileMenu(!mobileMenu)} aria-label="Abrir menu" aria-expanded={mobileMenu} aria-controls="main-sidebar"><Menu/></button>{has('settings.read')&&<div className="event-chip"><Heart size={17}/><div><small>DATA DO CASAMENTO</small><strong>{weddingDate?weddingDate.toLocaleDateString('pt-BR',{day:'numeric',month:'long',year:'numeric'}):'Defina a data'}</strong></div>{has('settings.write')&&<button onClick={()=>setSettingsEdit('date')}>Editar</button>}</div>}<div className="top-actions"><button aria-label="Ajuda"><CircleHelp size={18}/><span>Ajuda</span></button>{onSignOut&&<button onClick={onSignOut} aria-label="Sair da conta" title="Sair da conta"><LogOut size={18}/><span>Sair</span></button>}</div></header>
      {error&&<div className="error-banner"><span>{error}</span><button onClick={refresh}>Tentar novamente</button><button aria-label="Fechar aviso" onClick={()=>setError('')}><X size={16}/></button></div>}
      <div className={`content ${viewAreas[view]&&!has(viewAreas[view]+'.write')?'read-only-content':''}`} onClickCapture={guardReadOnly}>
        {view==='dashboard'&&<>
          <section className="welcome-row"><div><p className="eyebrow">OLÁ, CASAL</p><h1>Vamos organizar o <em>grande dia?</em></h1><p className="subtitle">Tudo o que vocês precisam, reunido em um só lugar.</p></div>{has('settings.read')&&<div className="countdown"><small>{daysLeft===null?'DATA EM BREVE':'FALTAM'}</small><strong>{daysLeft===null?'—':daysLeft}</strong><span>{daysLeft===null?'':'dias'}</span><p>{daysLeft===null?'Adicione a data do casamento':'para o “sim” mais esperado'}</p></div>}</section>
          <section className="stats-grid">
            {has('tasks.read')&&<article className="stat-card"><div className="stat-icon"><CheckCheck size={19}/></div><div><span>TAREFAS</span><strong>{doneCount} de {tasks.length}</strong><small>concluídas</small></div><div className="ring" style={{'--p':`${taskPercent}%`}}><b>{taskPercent}%</b></div></article>}
            {has('guests.read')&&<article className="stat-card guests-card"><div className="stat-icon"><Users size={19}/></div><div><span>CONVIDADOS</span><strong>{guests.length}</strong><small>{confirmedCount} confirmados</small></div><button className="arrow" onClick={()=>go('guests')}><ChevronRight size={17}/></button></article>}
            {has('finance.read')&&<article className="stat-card budget-card"><div className="stat-icon"><CircleDollarSign size={19}/></div><div><span>COMPROMETIDO</span><strong>{money(contractedTotal)}</strong><small>{money(dueTotal)} a pagar</small></div><button className="arrow" onClick={()=>go('budget')}><ChevronRight size={17}/></button></article>}
          </section>
          {has('tasks.read')&&<section className="dashboard-grid"><article className="panel"><div className="panel-head"><div><span>PRÓXIMOS PASSOS</span><h2>Sua agenda</h2></div><button onClick={()=>go('tasks')}>Ver todas →</button></div>{tasks.slice().sort((a,b)=>a.done-b.done||String(a.date).localeCompare(String(b.date))).slice(0,4).map(t=><TaskRow key={t.id} task={t} onToggle={has('tasks.write')?()=>toggleTask(t):undefined} onInvite={t.actionKey==='invite-partner'&&has('access.manage')?openPartnerInvite:undefined}/>)}{!tasks.length&&<Empty>Nenhuma tarefa disponível.</Empty>}</article>
            <article className="panel progress-panel"><div className="panel-head"><div><span>SEU PROGRESSO</span><h2>O plano está tomando forma</h2></div></div><div className="big-progress" style={{'--p':`${taskPercent}%`}}><div><strong>{taskPercent}%</strong><span>tarefas concluídas</span></div></div><p>Cada item concluído deixa o grande dia mais perto.</p><button className="primary" onClick={()=>go('tasks')}>Abrir agenda</button></article></section>}
        </>}

        {view==='tasks'&&<>
          <section className="agenda-topline">
            <h1>Agenda de Tarefas</h1>
            <div className="agenda-progress-wrap"><div className="agenda-progress-copy">Você completou <strong>{doneCount} de {tasks.length}</strong> tarefas</div><div className="agenda-progress"><i style={{width:`${taskPercent}%`}}/></div></div>
            <div className="agenda-actions"><button onClick={downloadTasks}><Download size={17}/>Baixar</button><button onClick={()=>window.print()}><Printer size={17}/>Imprimir</button></div>
          </section>
          <div className="agenda-layout">
            <button className="mobile-filter-toggle" onClick={()=>setMobileFilters(!mobileFilters)} aria-expanded={mobileFilters} aria-controls="agenda-filters">Filtros da agenda <span>{mobileFilters?'Fechar':'Abrir'}</span></button>
            <aside id="agenda-filters" className={`agenda-filters ${mobileFilters?'mobile-open':''}`}>
              <section><h2>POR ESTADO</h2><button className={taskFilter==='done'?'selected':''} onClick={()=>setTaskFilter(taskFilter==='done'?'all':'done')}><i className="filter-dot complete"/>Completas<span>{doneCount}</span></button><button className={taskFilter==='pending'?'selected':''} onClick={()=>setTaskFilter(taskFilter==='pending'?'all':'pending')}><i className="filter-dot pending"/>Pendentes<span>{tasks.length-doneCount}</span></button></section>
              <section className="timeline-filter"><h2>POR DATA</h2>{taskPhases.map(phase=><button key={phase} className={taskPhaseFilter===phase?'selected':''} onClick={()=>setTaskPhaseFilter(taskPhaseFilter===phase?'all':phase)}><i className="filter-dot date-dot"/>{phase}<span>{tasks.filter(t=>t.phase===phase).length}</span></button>)}</section>
              <section><h2>POR CATEGORIA</h2><button className={taskCategoryFilter==='Essenciais'?'selected':''} onClick={()=>setTaskCategoryFilter(taskCategoryFilter==='Essenciais'?'all':'Essenciais')}>Essenciais<span>{tasks.filter(t=>t.essential).length}</span></button>{categoryOptions.map(category=><button key={category} className={taskCategoryFilter===category?'selected':''} onClick={()=>setTaskCategoryFilter(taskCategoryFilter===category?'all':category)}>{category}<span>{tasks.filter(t=>t.category===category).length}</span></button>)}</section>
            </aside>
            <div className="agenda-main">
              <label className="task-search"><Search size={17}/><input value={taskSearch} onChange={e=>setTaskSearch(e.target.value)} placeholder="Buscar tarefa"/></label>
              <button className="task-create" onClick={()=>add('task')}><span><Plus size={22}/></span>Criar nova tarefa...</button>
              {orderedTaskGroups.map(({phase,tasks:groupTasks})=><section className="agenda-group" key={phase}><header><h2>{phase}</h2><span>{phaseDateLabel(phase,settings.weddingDate)}</span></header><div className="agenda-task-list">{groupTasks.map(t=>{const linkedVendor=vendors.find(v=>Number(v.id)===Number(t.vendorId));const choosingProvider=providerPickerTask===t.id;return <article className={`agenda-task ${t.done?'done':''}`} key={t.id}><button className={`agenda-check ${t.done?'checked':''}`} onClick={()=>toggleTask(t)} aria-label={t.done?'Reabrir tarefa':'Concluir tarefa'}>{t.done&&<Check size={17}/>}</button><div className="agenda-task-content"><strong>{t.title}</strong><div className="agenda-task-meta"><small className="agenda-category">{t.category}</small>{t.essential&&<small className="essential-label">Essencial</small>}</div>{(t.assignedTo||t.notes)&&<div className="task-coordination">{t.assignedTo&&<small><UserRound size={12}/>{t.assignedTo}</small>}{t.notes&&<small className="task-note" title={t.notes}>{t.notes}</small>}</div>}{t.actionKey==='invite-partner'&&has('access.manage')&&<button className="task-action-link" onClick={openPartnerInvite}><Users size={14}/>Convidar pessoa</button>}{t.providerCategory&&<div className="task-provider-link">{linkedVendor&&<span>{linkedVendor.name} · {linkedVendor.status}</span>}{choosingProvider&&<><select aria-label={`Fornecedor para ${t.title}`} value={t.vendorId||''} onChange={e=>mutate(`/tasks/${t.id}`,'PATCH',{vendorId:e.target.value?Number(e.target.value):null})}><option value="">Selecionar fornecedor/local</option>{vendors.map(v=><option key={v.id} value={v.id}>{v.name} · {v.category}</option>)}</select><button onClick={()=>createProviderForTask(t)}><Plus size={13}/>Cadastrar</button><button className="provider-close" onClick={()=>setProviderPickerTask(null)}>Cancelar</button></>}{!choosingProvider&&<button onClick={()=>setProviderPickerTask(t.id)}>{linkedVendor?'Alterar vínculo':`Vincular ${t.providerCategory.toLowerCase()}`}</button>}{linkedVendor&&<button className="task-budget-link" onClick={()=>go('budget')}>Orçamento</button>}</div>}</div><small className="agenda-task-date">{t.date?formatDate(t.date):'—'}</small><button className="icon-btn danger agenda-delete" onClick={()=>remove('tasks',t.id)} aria-label="Excluir tarefa"><Trash2 size={15}/></button></article>})}</div></section>)}
              {!filteredTasks.length&&<Empty>Nenhuma tarefa corresponde a esses filtros.</Empty>}
            </div>
          </div>
        </>}

        {view==='guests'&&<>
          <PageHead eyebrow="LISTA DE CONVIDADOS" title={<>Quem vai <em>celebrar?</em></>} subtitle="Acompanhe respostas, copie links de RSVP e organize as necessidades de cada pessoa." action="Adicionar convidado" onAction={()=>add('guest')}/>
          <div className="mini-stats">{[['Convites',guests.length],['Pessoas confirmadas',confirmedCount],['Aguardando',guests.filter(g=>g.status==='pending').length],['Não irão',guests.filter(g=>g.status==='declined').length]].map(([label,n])=><div className="mini-stat" key={label}><strong>{n}</strong><span>{label}</span></div>)}</div>
          <Toolbar search={guestSearch} setSearch={setGuestSearch} placeholder="Buscar convidado"><select value={guestFilter} onChange={e=>setGuestFilter(e.target.value)}><option value="all">Todos</option><option value="confirmed">Confirmados</option><option value="pending">Aguardando</option><option value="declined">Não irão</option></select></Toolbar>
          <div className="table-wrap"><table><thead><tr><th>CONVIDADO</th><th>GRUPO E ACOMPANHANTE</th><th>CONFIRMAÇÃO</th><th>CONTATO</th><th>RESTRIÇÕES E ACESSIBILIDADE</th><th>LINK / AÇÕES</th></tr></thead><tbody>{guests.filter(g=>g.name.toLowerCase().includes(guestSearch.toLowerCase())&&(guestFilter==='all'||g.status===guestFilter)).map(g=><tr key={g.id}><td><div className="person"><div className="person-avatar">{g.name.split(' ').map(x=>x[0]).slice(0,2).join('')}</div><strong>{g.name}</strong></div></td><td>{g.group}{g.plusOneName&&<small className="guest-table-detail">+ {g.plusOneName}</small>}</td><td><button className={`status ${g.status}`} onClick={()=>changeGuest(g,{status:({pending:'confirmed',confirmed:'declined',declined:'pending'})[g.status],tableId:g.status==='confirmed'?null:g.tableId})}>{({confirmed:'Confirmado',pending:'Aguardando',declined:'Não irá'})[g.status]}</button>{g.rsvpDeadline&&<small className="guest-table-detail">Até {formatDate(g.rsvpDeadline)}</small>}</td><td>{g.phone||'—'}</td><td>{[g.diet&&g.diet!=='—'?g.diet:null,g.accessibility].filter(Boolean).join(' · ')||'—'}</td><td><div className="guest-row-actions"><button className="guest-copy-link" onClick={()=>navigator.clipboard.writeText(`${window.location.origin}/rsvp/${g.rsvpToken}`).then(()=>notify('Link de RSVP copiado')).catch(()=>notify('Não foi possível copiar o link'))}><ClipboardList size={14}/>Copiar RSVP</button><button className="icon-btn" onClick={()=>editRecord('guest',g)} aria-label={`Editar ${g.name}`}><UserRound size={15}/></button><button className="icon-btn danger" onClick={()=>remove('guests',g.id)} aria-label={`Excluir ${g.name}`}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table>{guests.length===0&&<Empty>Adicione convidados para acompanhar as confirmações e gerar os links individuais de RSVP.</Empty>}</div>
        </>}

        {view==='budget'&&<>
          <PageHead eyebrow="FINANÇAS" title={<>Orçamento do <em>casamento</em></>} subtitle="Veja o que foi contratado, pago e ainda falta pagar." action="Adicionar despesa" onAction={()=>add('expense')}/>
          <section className="budget-summary-grid">
            <article className="budget-stat budget-stat-limit"><div className="budget-stat-top"><span>ORÇAMENTO DEFINIDO</span><i><Wallet size={17}/></i></div><strong>{money(settings.budget)}</strong>{has('finance.write')&&<button onClick={()=>setSettingsEdit('budget')}>Editar limite <ChevronRight size={13}/></button>}</article>
            <article className="budget-stat budget-stat-committed"><div className="budget-stat-top"><span>TOTAL COMPROMETIDO</span><i><Store size={17}/></i></div><strong>{money(contractedTotal)}</strong><small>Contratos e despesas</small></article>
            <article className="budget-stat budget-stat-paid"><div className="budget-stat-top"><span>JÁ PAGO</span><i><CheckCheck size={17}/></i></div><strong>{money(paidTotal)}</strong><small>Pagamentos registrados</small></article>
            <article className="budget-stat balance-card"><div className="budget-stat-top"><span>FALTA PAGAR</span><i><CalendarClock size={17}/></i></div><strong>{money(dueTotal)}</strong><small>Saldo de contratos e despesas</small></article>
          </section>
          <section className="budget-usage"><div><strong><CircleDollarSign size={16}/> Uso do orçamento</strong><span>{money(contractedTotal)} de {money(settings.budget)}</span></div><div className="bar"><i style={{width:`${Math.min(100,contractedTotal/Math.max(1,Number(settings.budget))*100)}%`}}/></div><small>{money(Number(settings.budget)-contractedTotal)} disponíveis no limite definido</small></section>
          {has('finance.write')&&<div className="plan-toolbar"><button className="primary" onClick={()=>setPlanOpen(true)}><CreditCard size={16}/> Gerenciar parcelas</button></div>}
          <PaymentsPanel payments={payments} vendors={vendors} expenses={expenses} onAdd={()=>add('payment')} onPaid={payment=>mutate(`/payments/${payment.id}`,'PATCH',{paid:true})} onDelete={payment=>remove('payments',payment.id)}/>
          {negotiatingVendors.length>0&&<section className="budget-proposals"><header><div><h2>Fornecedores em negociação</h2><p>Confirme a contratação para incluir o contrato no total e na categoria correspondente.</p></div><div className="proposal-summary"><strong>{money(negotiationTotal)}</strong><small>{negotiatingVendors.length} {negotiatingVendors.length===1?'proposta':'propostas'}</small></div></header><div className="proposal-list">{negotiatingVendors.map(v=><article className="proposal-row" key={v.id}><div className="proposal-ident"><strong>{v.name}</strong><span>{v.category}{v.linkedTasks>0?` · ${v.linkedTasks} tarefa${v.linkedTasks===1?'':'s'} vinculada${v.linkedTasks===1?'':'s'}`:''}</span></div><div className="proposal-value"><span>Contrato</span><strong>{money(v.contractAmount)}</strong></div><div className="proposal-value"><span>Pago</span><strong>{money(v.paidAmount)}</strong></div><div className="proposal-value proposal-balance"><span>Falta pagar</span><strong>{money(Math.max(0,Number(v.contractAmount||0)-Number(v.paidAmount||0)))}</strong></div><button className="proposal-confirm" onClick={()=>mutate(`/vendors/${v.id}`,'PATCH',{status:'Contratado'})}>Confirmar contratação</button><button className="budget-edit" onClick={()=>editRecord('vendor',v)}>Editar</button></article>)}</div></section>}
          <div className="budget-section-heading"><div><h2>Contratos e despesas</h2><p>Valores organizados por categoria, incluindo fornecedores vinculados às tarefas.</p></div><button onClick={()=>{setProviderTask(null);setEditingRecord(null);setModal('vendor')}}><Plus size={15}/>Cadastrar fornecedor</button></div>
          <div className="budget-groups">{budgetGroups.map(({category,items})=>{const amount=items.reduce((sum,item)=>sum+item.amount,0),paid=items.reduce((sum,item)=>sum+item.paid,0),categoryShare=Math.min(100,amount/Math.max(1,Number(settings.budget))*100);return <section className="budget-category-card" key={category}><header><div className="budget-category-heading"><div><h3>{category}</h3><span>{items.length} {items.length===1?'item':'itens'}</span></div><div className="budget-category-meter"><div><i style={{width:`${categoryShare}%`}}/></div><span>{categoryShare.toFixed(0)}% do limite</span></div></div><div className="budget-category-total"><strong>{money(amount)}</strong><small>Pago {money(paid)} · Falta {money(Math.max(0,amount-paid))}</small></div></header><div className="budget-lines">{items.map(item=>{const record=item.type==='vendor'?vendors.find(v=>Number(v.id)===Number(item.id)):expenses.find(e=>Number(e.id)===Number(item.id));const paymentAwaitingContract=item.type==='vendor'&&record?.status==='Em negociação'&&item.paid>0;return <div className="budget-line budget-entry" key={item.key}>
              <div className="budget-line-name"><span className={`budget-line-kind ${item.type}`}>{item.type==='vendor'?(paymentAwaitingContract?'PAGO':'CONTRATO'):'DESPESA'}</span><strong>{item.name}</strong>{item.type==='vendor'&&<small>{paymentAwaitingContract?'Pagamento registrado; contratação pendente':record?.contact||'Fornecedor contratado'}</small>}</div>
              <div className="budget-entry-actions">
                {paymentAwaitingContract?<button className="budget-edit" onClick={()=>mutate(`/vendors/${item.id}`,'PATCH',{status:'Contratado'})}>Confirmar</button>:<button className="budget-edit" onClick={()=>editRecord(item.type,record)}>Editar</button>}
                <button className="icon-btn danger" onClick={()=>remove(item.type==='vendor'?'vendors':'expenses',item.id)} aria-label={`Excluir ${item.name}`}><Trash2 size={15}/></button>
              </div>
              <div className="budget-entry-values">
                <div className="budget-line-amount"><span>Valor</span><strong>{money(item.amount)}</strong></div>
                <div className="budget-line-paid"><span>Pago</span><strong>{money(item.paid)}</strong></div>
                <div className="budget-line-due"><span>Saldo</span><strong>{money(Math.max(0,item.amount-item.paid))}</strong></div>
              </div></div>})}</div></section>})}</div>
          {!budgetGroups.length&&<div className="budget-empty"><Wallet size={25}/><h3>{negotiatingVendors.length?'Nenhum contrato confirmado ainda':'Seu orçamento começa aqui'}</h3><p>{negotiatingVendors.length?'Confirme uma contratação acima para que o valor apareça aqui, na categoria do fornecedor.':'Cadastre um fornecedor e marque como contratado para acompanhar contrato, pagamentos e saldo por categoria.'}</p>{!negotiatingVendors.length&&<button className="primary" onClick={()=>{setProviderTask(null);setEditingRecord(null);setModal('vendor')}}><Plus size={15}/>Cadastrar fornecedor</button>}</div>}
        </>}

        {view==='timeline'&&<TimelinePage events={timeline} vendors={vendors} onAdd={()=>add('timeline')} onEdit={event=>editRecord('timeline',event)} onDelete={remove}/>}
        {view==='documents'&&<DocumentsPage documents={documents} vendors={vendors} tasks={tasks} expenses={expenses} refresh={refresh} notify={notify} canEdit={has('documents.write')} onDelete={doc=>remove('documents',doc.id)}/>}
        {view==='users'&&has('access.manage')&&<UsersPage currentUser={signedInUser} notify={notify} initialInvite={inviteFromTask}/>}
        {view==='decisions'&&<DecisionsPage decisions={decisions} vendors={vendors} mutate={mutate} remove={remove}/>}
        {view==='tables'&&<><PageHead eyebrow="MAPA DO SALÃO" title={<>Organizador de <em>mesas</em></>} subtitle="Distribua os convidados confirmados pelo salão." action="Adicionar mesa" onAction={()=>add('table')}/><div className="seating-layout"><aside><h3>Convidados sem mesa</h3><p>Escolha uma mesa para acomodar cada pessoa confirmada.</p>{guests.filter(g=>g.status==='confirmed'&&!g.tableId).map(g=><div className="guest-seat" key={g.id}><span>{g.name}{g.plusOneName&&` + ${g.plusOneName}`}</span><select aria-label={`Mesa de ${g.name}`} disabled={!has('guests.write')} value="" onChange={e=>changeGuest(g,{tableId:Number(e.target.value)})}><option value="" disabled>Escolher mesa</option>{tables.map(t=>{const occupancy=guests.filter(x=>Number(x.tableId)===Number(t.id)).reduce((sum,x)=>sum+(x.status==='confirmed'&&x.plusOneName?2:1),0);return <option key={t.id} value={t.id} disabled={occupancy>=t.seats}>{t.name} ({occupancy}/{t.seats}){occupancy>=t.seats?' · cheia':''}</option>})}</select></div>)}{guests.filter(g=>g.status==='confirmed'&&!g.tableId).length===0&&<Empty>Todos estão acomodados.</Empty>}</aside><div className="floor">{tables.map(t=>{const placed=guests.filter(g=>Number(g.tableId)===Number(t.id));const occupancy=placed.reduce((sum,g)=>sum+(g.status==='confirmed'&&g.plusOneName?2:1),0);return <article className="table-card" key={t.id}><div><strong>{t.name}</strong><span>{occupancy} de {t.seats} lugares</span><div className="seated-list">{placed.map(g=><button key={g.id} title="Remover desta mesa" disabled={!has('guests.write')} onClick={()=>changeGuest(g,{tableId:null})}>{g.name.split(' ')[0]}{g.plusOneName?` + ${g.plusOneName.split(' ')[0]}`:''} ×</button>)}</div><button className="small-delete" onClick={()=>remove('tables',t.id)}>Excluir mesa</button></div></article>})}{!tables.length&&<Empty>Adicione mesas para começar a distribuir os convidados.</Empty>}</div></div></>}

        {view==='vendors'&&<><PageHead eyebrow="PARCEIROS" title={<>Meus <em>fornecedores</em></>} subtitle="Acompanhe contratos, condições de pagamento, parcelas e vínculos com as tarefas." action="Adicionar fornecedor" onAction={()=>{setProviderTask(null);setEditingRecord(null);add('vendor')}}/><div className="vendor-grid">{vendors.map((v,i)=><article className="vendor-card" key={v.id}><div className="vendor-icon">{['⌂','◉','✿','♫'][i%4]}</div><h3>{v.name}</h3><p>{v.category}</p><p>{v.contact||'Contato não informado'}</p><p className="vendor-task-count">{v.linkedTasks||0} tarefas vinculadas</p><div className="vendor-finances"><div><span>Contrato</span><strong>{money(v.contractAmount)}</strong></div><div><span>Pago</span><strong>{money(v.paidAmount)}</strong></div><div><span>Saldo</span><strong>{money(Math.max(0,Number(v.contractAmount||0)-Number(v.paidAmount||0)))}</strong></div></div><footer><button className={`status ${v.status!=='Em negociação'?'confirmed':'pending'}`} onClick={()=>mutate(`/vendors/${v.id}`,'PATCH',{status:v.status==='Em negociação'?'Contratado':'Em negociação'})}>{v.status}</button><button className="vendor-edit" onClick={()=>editRecord('vendor',v)}>Editar cadastro</button>{has('finance.write')&&<button className="vendor-edit" onClick={()=>setPlanOpen('vendor:'+v.id)}>Gerenciar parcelas</button>}<button className="icon-btn danger" onClick={()=>remove('vendors',v.id)} aria-label={`Excluir ${v.name}`}><Trash2 size={15}/></button></footer></article>)}{!vendors.length&&<Empty>Cadastre os fornecedores e locais que vocês estão considerando. Ao marcar como contratado, o valor entra automaticamente no orçamento.</Empty>}</div></>}
      </div>
      {busy&&data&&<div className="sync-indicator">Sincronizando…</div>}
    </main>
    {planOpen&&<PaymentPlanModal vendors={vendors} expenses={expenses} payments={payments} initialTarget={typeof planOpen==='string'?planOpen:''} close={()=>setPlanOpen(false)} onSaved={async()=>{await refresh();setPlanOpen(false);notify('Parcelas salvas')}}/>}
    {modal&&<Modal type={modal} settings={settings} vendors={vendors} expenses={expenses} initialValues={editingRecord?.type===modal?editingRecord.record:providerTask?{category:providerTask.providerCategory}:undefined} close={()=>{setModal(null);setProviderTask(null);setProviderPickerTask(null);setEditingRecord(null)}} submit={saveModal}/>}
    {settingsEdit&&<Modal type={settingsEdit} settings={settings} vendors={vendors} expenses={expenses} close={()=>setSettingsEdit(null)} submit={async(_type,values)=>mutate('/settings','PATCH',{[settingsEdit==='date'?'weddingDate':'budget']:settingsEdit==='date'?values.weddingDate:Number(values.budget)})}/>}
    <div className={`toast ${toast?'show':''}`}>{toast}</div>
  </div>;
}

function PageHead({eyebrow,title,subtitle,action,onAction}){return <div className="page-head"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{subtitle}</p></div><button className="primary" onClick={onAction}><Plus size={16}/>{action}</button></div>}
function Toolbar({search,setSearch,placeholder,children}){return <div className="toolbar"><label className="search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={placeholder}/></label>{children}</div>}
function TaskRow({task,onToggle,onDelete,onInvite,full=false}){return <div className={`task-row ${task.done?'done':''}`}><button className={`check ${task.done?'done':''}`} onClick={onToggle} disabled={!onToggle} aria-label={task.done?'Reabrir tarefa':'Concluir tarefa'}>{task.done&&<Check size={14}/>}</button><div><strong>{task.title}</strong><small>{formatDate(task.date)}</small>{onInvite&&<button className="task-action-link" onClick={onInvite}><Users size={14}/>Convidar pessoa</button>}</div><small className="tag">{task.category}</small>{full&&<button className="icon-btn danger" onClick={onDelete} aria-label="Excluir tarefa"><Trash2 size={15}/></button>}</div>}
function Empty({children}){return <div className="empty">{children}</div>}

function Modal({type,settings={},vendors=[],expenses=[],initialValues={},close,submit}){
  const vendorOptions=vendors.map(v=>[String(v.id),v.name]),expenseOptions=expenses.filter(e=>Number(e.amount||0)>Number(e.paid||0)).map(e=>[`expense:${e.id}`,`${e.name} · falta ${money(Number(e.amount)-Number(e.paid))}`]),payableVendorOptions=vendors.filter(v=>Number(v.contractAmount||0)>Number(v.paidAmount||0)).map(v=>[`vendor:${v.id}`,`${v.name} · falta ${money(Number(v.contractAmount)-Number(v.paidAmount))}`]);
  const configs={task:{eyebrow:'AGENDA',title:initialValues.id?'Editar tarefa':'Nova tarefa',fields:[['title','Nome da tarefa','text'],['date','Prazo','date',today()],['phase','Período','select',taskPhases],['category','Categoria','select',taskCategories],['providerCategory','Fornecedor ou local relacionado','select',[['','Sem vínculo'],...providerCategories]],['assignedTo','Responsável','text'],['notes','Instruções e observações','textarea']]},guest:{eyebrow:'CONVIDADOS',title:initialValues.id?'Editar convidado':'Adicionar convidado',fields:[['name','Nome completo','text'],['group','Grupo','select',['Família da noiva','Família do noivo','Amigos','Trabalho','Outros']],['status','Confirmação','select',[['pending','Aguardando'],['confirmed','Confirmado'],['declined','Não irá']]],['phone','Telefone ou contato','tel'],['plusOneName','Nome do acompanhante','text'],['rsvpDeadline','Prazo para confirmar','date'],['diet','Restrição alimentar','text','—'],['accessibility','Acessibilidade e observações','textarea']]},expense:{eyebrow:'ORÇAMENTO',title:initialValues.id?'Editar despesa':'Nova despesa',fields:[['name','Descrição','text'],['category','Categoria','select',budgetCategories],['amount','Valor total (R$)','number','0'],['paid','Valor já pago (R$)','number','0']]},vendor:{eyebrow:'FORNECEDORES E LOCAIS',title:initialValues.id?'Editar fornecedor':'Cadastrar fornecedor ou local',fields:[['name','Nome do fornecedor ou local','text'],['category','Categoria','select',providerCategories],['contact','Contato','text'],['status','Situa\u00e7\u00e3o','select',['Em negocia\u00e7\u00e3o','Contratado','Finalizado']]]},payment:{eyebrow:'ORÇAMENTO',title:'Agendar pagamento',fields:[['target','Contrato ou despesa','select',[['','Selecione uma conta'],...payableVendorOptions,...expenseOptions]],['amount','Valor da parcela (R$)','number','0'],['dueDate','Data de vencimento','date',today()],['description','Descrição da parcela','text']]},timeline:{eyebrow:'ROTEIRO DO DIA',title:initialValues.id?'Editar etapa':'Adicionar etapa',fields:[['time','Horário','time'],['title','O que vai acontecer?','text'],['location','Local','text'],['assignedTo','Responsável','text'],['vendorId','Fornecedor relacionado','select',[['','Sem fornecedor'],...vendorOptions]],['notes','Detalhes','textarea']]},table:{eyebrow:'MAPA DO SALÃO',title:'Adicionar mesa',fields:[['name','Nome da mesa','text'],['seats','Quantidade de lugares','number','8']]},date:{eyebrow:'DATA DO EVENTO',title:'Data do casamento',fields:[['weddingDate','Data','date',String(settings.weddingDate||'').slice(0,10)]]},budget:{eyebrow:'ORÇAMENTO',title:'Limite de orçamento',fields:[['budget','Orçamento total (R$)','number',settings.budget??0]]}};
  const config=configs[type];
  if(type==='payment'){config.fields[0][3]=[['','Selecione uma conta'],...payableVendorOptions,...expenseOptions]}
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <section className="modal" role="dialog" aria-modal="true">
      <button className="modal-close" onClick={close} aria-label="Fechar"><X size={20}/></button>
      <p className="eyebrow">{config.eyebrow}</p><h2>{config.title}</h2>
      {type==='vendor'&&<p className="modal-hint">Após cadastrar, use Gerenciar parcelas no orçamento ou no cartão do fornecedor para informar valores e condições de pagamento.</p>}
      {type==='payment'&&<p className="modal-hint">{payableVendorOptions.length||expenseOptions.length?'A parcela não pode ultrapassar o saldo restante do contrato ou da despesa.':'Não há contratos ou despesas com saldo pendente para agendar.'}</p>}
      <form onSubmit={e=>{e.preventDefault();submit(type,Object.fromEntries(new FormData(e.currentTarget)))}}>
        {config.fields.map(([name,label,kind,options])=><div className="field" key={name}>
          <label htmlFor={`field-${name}`}>{label}</label>
          {kind==='select'?<select id={`field-${name}`} name={name} defaultValue={initialValues[name]??(Array.isArray(options?.[0])?options[0][0]:options?.[0])} required={!['providerCategory','vendorId'].includes(name)}>{options.map(option=>{const [value,text]=Array.isArray(option)?option:[option,option];return <option value={value} key={value}>{text}</option>})}</select>:kind==='textarea'?<textarea id={`field-${name}`} name={name} rows="3" defaultValue={initialValues[name]??''}/>:<input id={`field-${name}`} name={name} type={kind} min={kind==='number'?(name==='installmentCount'?'1':'0'):undefined} max={name==='installmentCount'?60:undefined} step={kind==='number'?(name==='installmentCount'?'1':'0.01'):undefined} defaultValue={initialValues[name]??(options||(name==='installmentCount'?1:undefined))} required={!(type==='vendor'&&['contact'].includes(name))&&!(type==='payment'&&name==='description')}/>}
        </div>)}
        <button className="primary" type="submit">Salvar</button>
      </form>
    </section>
  </div>
}

const rsvpMatch=window.location.pathname.match(/^\/rsvp\/([^/]+)\/?$/);
createRoot(document.getElementById('root')).render(rsvpMatch?<RsvpPage token={decodeURIComponent(rsvpMatch[1])}/>:<AuthGate><App/></AuthGate>);
