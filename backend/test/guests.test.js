import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Run against a disposable local database and API only.
test('a confirmação é do convite e os dados e lugares são individuais', {skip:process.env.ALLOW_LOCAL_TENANCY_TESTS!=='true'},async()=>{
  const base=process.env.TEST_API_URL||'http://localhost:3001/api',suffix=randomUUID();
  async function call(path,method='GET',body,token){
    const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:response.status,data:response.status===204?null:await response.json()};
  }
  async function register(name){
    const r=await call('/auth/register','POST',{name,email:name+suffix+'@example.test',password:'Senha de teste 123456',spaceName:name});
    assert.equal(r.status,201);return r.data.token;
  }
  const a=await register('a'),b=await register('b');
  const first=await call('/guests','POST',{name:'Cezar',status:'confirmed'},a);
  assert.equal(first.status,201);
  const second=await call('/guests','POST',{name:'Larissa',linkToGuestId:first.data.id},a);
  assert.equal(second.status,201);assert.equal(second.data.invitationGroup,first.data.invitationGroup);
  assert.notEqual(second.data.rsvpToken,first.data.rsvpToken);assert.equal(second.data.status,'confirmed');
  assert.equal((await call('/guests','POST',{name:'Intruso',linkToGuestId:first.data.id},b)).status,404);
  const invitation=await call('/rsvp/'+first.data.rsvpToken);
  assert.equal(invitation.data.people.length,2);
  assert.equal((await call('/space','PATCH',{spaceName:'Sherline e Elder',firstName:'Sherline De Martini',secondName:'Elder Debertolis'},a)).status,200);
  const namedInvitation=await call('/rsvp/'+first.data.rsvpToken);
  assert.equal(namedInvitation.status,200);
  assert.equal(namedInvitation.data.firstPartnerName,'Sherline De Martini');
  assert.equal(namedInvitation.data.secondPartnerName,'Elder Debertolis');
  assert.equal(namedInvitation.data.spaceName,'Sherline e Elder');
  const response=await call('/rsvp/'+second.data.rsvpToken,'PATCH',{status:'confirmed',people:[
    {id:first.data.id,diet:'',accessibility:''},{id:second.data.id,diet:'Vegetariana',accessibility:''},
  ]});
  assert.equal(response.status,200);
  const table=await call('/tables','POST',{name:'Mesa 1',seats:8},a);
  assert.equal((await call('/guests/'+second.data.id,'PATCH',{tableId:table.data.id},a)).status,200);
  const all=(await call('/bootstrap','GET',undefined,a)).data.guests;
  assert.equal(all.find(g=>g.id===first.data.id).tableId,table.data.id);
  assert.equal(all.find(g=>g.id===second.data.id).tableId,table.data.id);
  const small=await call('/tables','POST',{name:'Mesa pequena',seats:1},a);
  assert.equal((await call('/guests/'+first.data.id,'PATCH',{tableId:small.data.id},a)).status,409);
  const stillTogether=(await call('/bootstrap','GET',undefined,a)).data.guests;
  assert.equal(stillTogether.find(g=>g.id===first.data.id).tableId,table.data.id);
  assert.equal(stillTogether.find(g=>g.id===second.data.id).tableId,table.data.id);
  assert.equal((await call('/guests/'+second.data.id,'PATCH',{tableId:null},a)).status,200);
  const unseated=(await call('/bootstrap','GET',undefined,a)).data.guests;
  assert.equal(unseated.find(g=>g.id===first.data.id).tableId,null);
  assert.equal(unseated.find(g=>g.id===second.data.id).tableId,null);
  assert.equal(all.find(g=>g.id===second.data.id).diet,'Vegetariana');
  assert.equal((await call('/guests/'+first.data.id,'PATCH',{status:'declined'},a)).status,200);
  const declined=(await call('/bootstrap','GET',undefined,a)).data.guests;
  assert.equal(declined.find(g=>g.id===second.data.id).status,'declined');
  assert.equal(declined.find(g=>g.id===second.data.id).tableId,null);
  assert.equal((await call('/rsvp/'+first.data.rsvpToken,'PATCH',{status:'confirmed',people:[
    {id:'999999999',diet:'',accessibility:''},
  ]})).status,400);
  assert.equal((await call('/guests/'+second.data.id,'PATCH',{linkToGuestId:null},a)).status,200);
  const unlinked=(await call('/bootstrap','GET',undefined,a)).data.guests;
  assert.notEqual(unlinked.find(g=>g.id===second.data.id).invitationGroup,first.data.invitationGroup);
  const legacy=await call('/rsvp/'+first.data.rsvpToken,'PATCH',{status:'confirmed',plusOneName:'Pessoa antiga'});
  assert.equal(legacy.status,200);
  await call('/rsvp/'+first.data.rsvpToken,'PATCH',{status:'confirmed',plusOneName:'Pessoa antiga'});
  assert.equal((await call('/bootstrap','GET',undefined,a)).data.guests.filter(g=>g.name==='Pessoa antiga').length,1);
  const pair=await call('/guests','POST',{name:'Ana',additionalGuestName:'Bruno',rsvpDeadline:'2027-04-01'},a);
  assert.equal(pair.status,201);
  const paired=(await call('/bootstrap','GET',undefined,a)).data.guests.filter(g=>g.invitationGroup===pair.data.invitationGroup);
  assert.equal(paired.length,2);
  assert.equal(paired.find(g=>g.name==='Bruno').status,'pending');
  assert.notEqual(paired[0].rsvpToken,paired[1].rsvpToken);
  assert.equal((await call('/guests/'+pair.data.id,'PATCH',{additionalGuestName:'Clara'},a)).status,200);
  assert.equal((await call('/bootstrap','GET',undefined,a)).data.guests.filter(g=>g.invitationGroup===pair.data.invitationGroup).length,3);
  assert.equal((await call('/guests','POST',{name:'Teste',additionalGuestName:'x'.repeat(151)},a)).status,400);
  const family=await call('/guests','POST',{name:'Família',status:'confirmed',children:[
    {name:'Lia',age:5},{name:'Leo',age:6},{name:'Bia',age:3,buffetIncluded:true},
  ]},a);
  assert.equal(family.status,201,JSON.stringify(family.data));
  const familyGuests=(await call('/bootstrap','GET',undefined,a)).data.guests
    .filter(g=>g.invitationGroup===family.data.invitationGroup);
  assert.equal(familyGuests.length,4);
  const lia=familyGuests.find(g=>g.name==='Lia'),bia=familyGuests.find(g=>g.name==='Bia');
  assert.equal(lia.guestType,'child');assert.equal(lia.age,5);assert.equal(lia.status,'confirmed');
  assert.equal(bia.buffetIncluded,true);
  assert.equal((await call('/guests/'+family.data.id,'PATCH',{tableId:table.data.id},a)).status,200);
  const seatedFamily=(await call('/bootstrap','GET',undefined,a)).data.guests.filter(g=>g.invitationGroup===family.data.invitationGroup);
  assert.ok(seatedFamily.every(g=>g.tableId===table.data.id));
  assert.equal((await call('/couple-seating/group','PATCH',{tableId:Number(small.data.id)},a)).status,409);
  assert.equal((await call('/couple-seating/group','PATCH',{tableId:Number(table.data.id)},a)).status,204);
  const seatedCouple=(await call('/bootstrap','GET',undefined,a)).data.couple;
  assert.equal(seatedCouple.firstTableId,table.data.id);
  assert.equal(seatedCouple.secondTableId,table.data.id);
  assert.equal((await call('/guests/'+family.data.id,'PATCH',{children:[{name:'Nina',age:3}]},a)).status,200);
  const expanded=(await call('/bootstrap','GET',undefined,a)).data.guests.filter(g=>g.invitationGroup===family.data.invitationGroup);
  assert.equal(expanded.find(g=>g.name==='Nina').tableId,table.data.id);
  assert.equal((await call('/guests/'+lia.id,'PATCH',{tableId:table.data.id},a)).status,200);
  assert.equal((await call('/guests/'+lia.id,'PATCH',{age:4},a)).status,200);
  assert.equal((await call('/guests','POST',{name:'Sem idade',guestType:'child'},a)).status,400);
  assert.equal((await call('/guests','POST',{name:'Inválido',children:[{name:'Filho',age:-1}]},a)).status,400);
  const godparents=await call('/guests','POST',{name:'Ana',isGodparent:true,additionalGuestName:'Pedro',additionalIsGodparent:true,
    additionalPhone:'11999999999',additionalDiet:'Vegetariano',additionalAccessibility:'Observação',
    children:[{name:'Lia',age:5,isGodparent:false}]},a);
  assert.equal(godparents.status,201);
  let marked=(await call('/bootstrap','GET',undefined,a)).data.guests.filter(g=>g.invitationGroup===godparents.data.invitationGroup);
  assert.equal(marked.filter(g=>g.isGodparent).length,2);
  const pedro=marked.find(g=>g.name==='Pedro');
  assert.equal(pedro.phone,'11999999999');assert.equal(pedro.diet,'Vegetariano');assert.equal(pedro.accessibility,'Observação');
  assert.equal((await call('/guests/'+pedro.id,'PATCH',{isGodparent:false},a)).status,200);
  marked=(await call('/bootstrap','GET',undefined,a)).data.guests.filter(g=>g.invitationGroup===godparents.data.invitationGroup);
  assert.equal(marked.length,3);assert.equal(marked.filter(g=>g.isGodparent).length,1);
  assert.equal((await call('/guests','POST',{name:'Inválido',isGodparent:'sim'},a)).status,400);
});
