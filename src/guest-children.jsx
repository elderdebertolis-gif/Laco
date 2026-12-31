import React from 'react';
import { Plus, X } from 'lucide-react';
import { BUFFET_MIN_AGE } from './guest-counts.js';

const buffetValue=value=>value===true?'yes':value===false?'no':'auto';
export const buffetOption=value=>value==='yes'?true:value==='no'?false:null;
const BuffetSelect=({value,onChange})=><label className="field"><span>Contagem no buffet</span>
  <select value={value} onChange={e=>onChange(e.target.value)}>
    <option value="auto">Automática (menores de {BUFFET_MIN_AGE} não contam)</option>
    <option value="yes">Conta no buffet</option><option value="no">Não conta no buffet</option>
  </select></label>;

export const initialGuestProfile=guest=>({guestType:guest?.guestType||'adult',age:guest?.age??'',
  buffet:buffetValue(guest?.buffetIncluded),isGodparent:Boolean(guest?.isGodparent)});
export const profilePayload=profile=>({guestType:profile.guestType,
  age:profile.guestType==='child'?Number(profile.age):null,
  buffetIncluded:profile.guestType==='child'?buffetOption(profile.buffet):null,isGodparent:profile.isGodparent});

export function GuestProfileFields({profile,setProfile}){
  const change=(key,value)=>setProfile(old=>({...old,[key]:value}));
  return <>
    <label className="guest-flag-check"><input type="checkbox" checked={profile.isGodparent} onChange={e=>change('isGodparent',e.target.checked)}/>Padrinho ou madrinha</label>
    {profile.guestType==='child'&&<>
      <label className="field"><span>Idade no dia do casamento</span><input type="number" min="0" max="120" step="1" required value={profile.age} onChange={e=>change('age',e.target.value)}/></label>
      <BuffetSelect value={profile.buffet} onChange={value=>change('buffet',value)}/>
    </>}
  </>;
}

export function GuestChildrenFields({children,setChildren}){
  const change=(index,key,value)=>setChildren(old=>old.map((child,i)=>i===index?{...child,[key]:value}:child));
  return <section className="guest-children-fields">
    <strong>Crianças no mesmo convite</strong>
    <p>Cada criança ocupa um lugar na mesa.</p>
    {children.map((child,index)=><div className="guest-child-fields" key={child.key}>
      <button type="button" className="guest-child-remove" onClick={()=>setChildren(old=>old.filter((_,i)=>i!==index))} aria-label="Remover criança"><X size={16}/></button>
      <label className="field"><span>Nome da criança</span><input required maxLength={150} value={child.name} onChange={e=>change(index,'name',e.target.value)}/></label>
      <label className="field"><span>Idade no dia do casamento</span><input type="number" min="0" max="120" step="1" required value={child.age} onChange={e=>change(index,'age',e.target.value)}/></label>
      <BuffetSelect value={child.buffet} onChange={value=>change(index,'buffet',value)}/>
      <label className="guest-flag-check"><input type="checkbox" checked={Boolean(child.isGodparent)} onChange={e=>change(index,'isGodparent',e.target.checked)}/>Padrinho ou madrinha</label>
    </div>)}
    <button type="button" className="guest-add-person" disabled={children.length>=50} onClick={()=>setChildren(old=>[...old,{key:globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random(),name:'',age:'',buffet:'auto'}])}>
      <Plus size={15}/>Adicionar criança
    </button>
  </section>;
}
