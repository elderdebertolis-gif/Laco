const joinNames=names=>names.length<2?names[0]||'':
  names.length===2?names.join(' e '):names.slice(0,-1).join(', ')+' e '+names.at(-1);

export function invitationAddressee(people){
  const adults=people.filter(p=>p.guestType!=='child').map(p=>p.name);
  const children=people.filter(p=>p.guestType==='child');
  if(!adults.length)return joinNames(children.map(p=>p.name));
  return joinNames(children.length?[...adults,'filhos']:adults);
}

export function coupleFirstNames(invitation){
  const firstWord=value=>String(value||'').trim().split(/\s+/)[0];
  const configured=[invitation.firstPartnerName,invitation.secondPartnerName].filter(value=>String(value||'').trim());
  if(configured.length)return configured.map(firstWord);
  for(const value of [invitation.spaceName,invitation.coupleName]){
    const parts=String(value||'').trim().replace(/^casamento(?:\s+(?:de|do|da))?\s+/i,'').split(/\s+e\s+/i);
    if(parts.length===2&&parts.every(part=>part.trim()))return parts.map(firstWord);
  }
  return [];
}
