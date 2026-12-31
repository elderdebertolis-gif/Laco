export const BUFFET_MIN_AGE=6;
export const guestLabel=guest=>guest.guestType==='child'&&guest.age!=null?
  `${guest.name} (${guest.age} ${Number(guest.age)===1?'ano':'anos'})`:guest.name;
export const countsForBuffet=guest=>typeof guest.buffetIncluded==='boolean'?guest.buffetIncluded:
  guest.guestType!=='child'||Number(guest.age)>=BUFFET_MIN_AGE;
export function buffetSummary(guests){
  const confirmed=guests.filter(g=>g.status==='confirmed');
  const included=confirmed.filter(countsForBuffet).length;
  return {confirmed:confirmed.length,included,excluded:confirmed.length-included};
}
