import { guestLabel } from './guest-counts.js';

export function seatingGroups(guests,couple){
  const invitations=new Map();
  for(const guest of guests.filter(g=>g.status==='confirmed')){
    const key=String(guest.invitationGroup||guest.id);
    if(!invitations.has(key))invitations.set(key,[]);
    invitations.get(key).push(guest);
  }
  const groups=[...invitations].map(([id,members])=>({
    id:'guest-'+id,type:'guest',members,
    labels:members.map(guestLabel),seats:members.map(g=>g.tableId??null),
  }));
  const partners=[{name:couple.firstName,tableId:couple.firstTableId},
    {name:couple.secondName,tableId:couple.secondTableId}].filter(p=>p.name);
  if(partners.length)groups.unshift({id:'couple',type:'couple',members:partners,
    labels:partners.map(p=>p.name),seats:partners.map(p=>p.tableId??null)});
  return groups.map(group=>{
    const ids=[...new Set(group.seats.filter(id=>id!=null).map(String))];
    const together=ids.length===1&&group.seats.every(id=>id!=null);
    return {...group,tableId:together?ids[0]:null,split:ids.length>0&&!together};
  });
}

export const occupiedSeats=(groups,tableId)=>groups.reduce((sum,g)=>
  sum+g.seats.filter(id=>id!=null&&String(id)===String(tableId)).length,0);

export const seatsNeeded=(group,tableId)=>group.seats.filter(id=>id==null||String(id)!==String(tableId)).length;

export function suggestedTable(group,tables,groups){
  const assigned=[...new Set(group.seats.filter(id=>id!=null).map(String))];
  if(assigned.length!==1)return null;
  const table=tables.find(t=>String(t.id)===assigned[0]);
  return table&&occupiedSeats(groups,table.id)+seatsNeeded(group,table.id)<=Number(table.seats)?table:null;
}
