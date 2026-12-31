import React, { useEffect, useRef, useState } from 'react';
import { Armchair, Check, Heart, Search, Users, X } from 'lucide-react';
import { occupiedSeats, seatingGroups, seatsNeeded, suggestedTable } from './seating-groups.js';
import './seating.css';

function PlacementDialog({group,tables,groups,onClose,onMove}){
  const dialog=useRef(null);
  const suggested=suggestedTable(group,tables,groups);
  const [selected,setSelected]=useState(group.tableId||String(suggested?.id||''));
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  useEffect(()=>{
    const element=dialog.current;
    element.showModal();
    return ()=>element.close();
  },[]);
  const fits=t=>occupiedSeats(groups,t.id)+seatsNeeded(group,t.id)<=Number(t.seats);
  const save=async id=>{
    setSaving(true);setError('');
    try{
      if(await onMove(group,id))onClose();
      else setError('Não foi possível alterar a mesa. Confira os lugares disponíveis e tente novamente.');
    }catch{setError('Não foi possível alterar a mesa. Tente novamente.')}
    finally{setSaving(false)}
  };
  return <dialog ref={dialog} className="seating-dialog seating-interactive"
    onCancel={e=>{e.preventDefault();if(!saving)onClose()}}>
    <div className="seating-dialog-head"><div><p className="eyebrow">ACOMODAÇÃO</p>
      <h2>{group.split?'Reunir grupo':group.tableId?'Alterar mesa':'Acomodar grupo'}</h2></div>
      <button type="button" className="seating-icon-button" aria-label="Fechar" disabled={saving} onClick={onClose}><X size={19}/></button>
    </div>
    <p className="seating-dialog-description">A alteração vale para todas as pessoas deste grupo.</p>
    <div className="seating-dialog-people"><Users size={17}/><div><strong>{group.labels.join(' · ')}</strong>
      <small>{group.labels.length} {group.labels.length===1?'lugar necessário':'lugares necessários'}</small></div></div>
    <form onSubmit={e=>{e.preventDefault();if(selected)save(Number(selected))}}>
      <label className="seating-dialog-field"><span>Mesa de destino</span>
        <select value={selected} onChange={e=>setSelected(e.target.value)} disabled={saving} required>
          <option value="">Selecione uma mesa</option>
          {tables.map(t=><option key={t.id} value={t.id} disabled={!fits(t)}>
            {t.name} · {occupiedSeats(groups,t.id)}/{t.seats} lugares ocupados{!fits(t)?' · sem espaço para o grupo':''}
          </option>)}
        </select>
      </label>
      {error&&<p className="seating-warning" role="alert">{error}</p>}
      <div className="seating-dialog-actions">
        {group.seats.some(id=>id!=null)&&<button type="button" className="seating-text-button" disabled={saving} onClick={()=>save(null)}>Retirar da mesa</button>}
        <button type="button" className="seating-text-button" disabled={saving} onClick={onClose}>Cancelar</button>
        <button className="primary" disabled={!selected||saving}>{saving?'Salvando…':'Confirmar mesa'}</button>
      </div>
    </form>
  </dialog>;
}

export function SeatingPage({guests,tables,couple,canSeat,canSeatGuest,canEditTables,onSeatCouple,onSeatGuest,onAdd,onDelete}){
  const [editing,setEditing]=useState(null),[search,setSearch]=useState(''),[filter,setFilter]=useState('all');
  const groups=seatingGroups(guests,couple);
  const pending=groups.filter(g=>!g.tableId);
  const allowed=g=>g.type==='couple'?canSeat:canSeatGuest;
  const move=(g,id)=>g.type==='couple'?onSeatCouple('group',id):onSeatGuest(g.members[0],id);
  const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const query=normalize(search.trim());
  const total=groups.reduce((sum,g)=>sum+g.labels.length,0);
  const assigned=tables.reduce((sum,t)=>sum+occupiedSeats(groups,t.id),0);
  const visible=tables.filter(t=>{
    const used=occupiedSeats(groups,t.id);
    const names=groups.filter(g=>g.seats.some(id=>id!=null&&String(id)===String(t.id))).flatMap(g=>g.labels);
    return (!query||normalize([t.name,...names].join(' ')).includes(query))&&
      (filter==='all'||(filter==='available'?used<Number(t.seats):used>=Number(t.seats)));
  });
  const pendingVisible=pending.filter(g=>!query||normalize(g.labels.join(' ')).includes(query));
  const editingGroup=groups.find(g=>g.id===editing);
  return <section className="seating-page">
    <div className="page-head"><div><p className="eyebrow">MAPA DO SALÃO</p><h1>Organizador de <em>mesas</em></h1>
      <p>Organize os lugares dos noivos e dos convidados por convite.</p></div>
      {canEditTables&&<button className="primary seating-interactive" onClick={onAdd}>+ Adicionar mesa</button>}</div>
    <div className="seating-summary" aria-label="Resumo da acomodação">
      <div><span>Mesas</span><strong>{tables.length}</strong></div>
      <div><span>Pessoas acomodadas</span><strong>{assigned}</strong></div>
      <div><span>Pessoas pendentes</span><strong>{total-assigned}</strong></div>
    </div>
    <div className="seating-layout">
      <aside className="seating-pending"><header><h2>Acomodação pendente</h2><span>{pending.length}</span></header>
        <p>Casais e filhos do mesmo convite ficam juntos.</p>
        {pendingVisible.map(g=>{
          const suggestion=suggestedTable(g,tables,groups);
          return <article className="seating-pending-card" key={g.id}>
            <div className="seating-group-icon">{g.type==='couple'?<Heart size={16}/>:<Users size={16}/>}</div>
            <div><strong>{g.labels.join(' · ')}</strong>
              <small>{g.labels.length} {g.labels.length===1?'pessoa':'pessoas'} · {g.split?'Grupo dividido':'Sem mesa'}</small></div>
            {g.split&&<p className="seating-warning">Parte do grupo já está em uma mesa.</p>}
            {allowed(g)&&<button className="seating-action seating-interactive" onClick={()=>setEditing(g.id)}>
              {suggestion?`Reunir em ${suggestion.name}`:g.split?'Reunir grupo':'Escolher mesa'}</button>}
          </article>;
        })}
        {!pendingVisible.length&&<p className="seating-empty">{pending.length?'Nenhum grupo encontrado.':'Todos estão acomodados.'}</p>}
      </aside>
      <section className="seating-map" aria-label="Mesas do salão">
        <div className="seating-map-header"><div><h2>Mesas do salão</h2><p>Consulte e mova grupos completos.</p></div></div>
        <div className="seating-toolbar">
          <label><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar mesa ou pessoa" aria-label="Buscar mesa ou pessoa"/></label>
          <select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filtrar mesas">
            <option value="all">Todas as mesas</option><option value="available">Com vagas</option><option value="full">Lotadas</option>
          </select>
        </div>
        <div className="seating-table-grid">
          {visible.map(t=>{
            const used=occupiedSeats(groups,t.id);
            const here=groups.filter(g=>g.seats.some(id=>id!=null&&String(id)===String(t.id)));
            return <article className="seating-table-card" key={t.id}>
              <header><div className="seating-table-icon"><Armchair size={19}/></div>
                <div><h3>{t.name}</h3><small>{used} de {t.seats} lugares</small></div></header>
              <div className="seating-meter" role="meter" aria-label="Ocupação da mesa" aria-valuemin={0} aria-valuemax={Number(t.seats)} aria-valuenow={Math.min(used,Number(t.seats))}>
                <i style={{width:`${Math.min(100,used/Number(t.seats)*100)}%`}}/></div>
              <div className="seating-table-people">
                {here.map(g=><div className="seating-table-person" key={g.id}>
                  <strong>{g.labels.filter((_,i)=>String(g.seats[i])===String(t.id)).join(' · ')}</strong>
                  {g.split&&<small className="seating-warning">Grupo dividido</small>}
                  {allowed(g)&&<button className="seating-text-button seating-interactive" onClick={()=>setEditing(g.id)}>
                    {g.split?'Reunir grupo':'Alterar mesa'}</button>}
                </div>)}
                {!here.length&&<p className="seating-empty">Mesa livre</p>}
              </div>
              {canEditTables&&<button className="seating-delete seating-interactive" onClick={()=>onDelete(t.id)}>Excluir mesa</button>}
            </article>;
          })}
        </div>
        {!visible.length&&<p className="seating-empty">{tables.length?'Nenhuma mesa encontrada.':'Adicione uma mesa para começar.'}</p>}
      </section>
    </div>
    {editingGroup&&<PlacementDialog key={editingGroup.id} group={editingGroup} tables={tables} groups={groups}
      onClose={()=>setEditing(null)} onMove={move}/>}
  </section>;
}
