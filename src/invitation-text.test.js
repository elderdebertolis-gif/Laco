import test from 'node:test';
import assert from 'node:assert/strict';
import { coupleFirstNames, invitationAddressee } from './invitation-text.js';

test('saudação de casal e família',()=>{
  const ana={name:'Ana',guestType:'adult'},rui={name:'Rui',guestType:'adult'},lia={name:'Lia',guestType:'child'};
  assert.equal(invitationAddressee([ana]),'Ana');
  assert.equal(invitationAddressee([ana,rui]),'Ana e Rui');
  assert.equal(invitationAddressee([ana,rui,lia]),'Ana, Rui e filhos');
  assert.equal(invitationAddressee([ana,lia]),'Ana e filhos');
  assert.equal(invitationAddressee([lia]),'Lia');
});

test('convite usa os primeiros nomes configurados ou o nome do espaço',()=>{
  assert.deepEqual(coupleFirstNames({firstPartnerName:'Sherline De Martini',secondPartnerName:'Elder Debertolis'}),['Sherline','Elder']);
  assert.deepEqual(coupleFirstNames({spaceName:'Casamento de Sherline De Martini e Elder Debertolis'}),['Sherline','Elder']);
  assert.deepEqual(coupleFirstNames({spaceName:'Sherline e Elder',coupleName:'Seu casamento'}),['Sherline','Elder']);
  assert.deepEqual(coupleFirstNames({coupleName:'Ana Silva e Rui Costa'}),['Ana','Rui']);
  assert.deepEqual(coupleFirstNames({spaceName:'Casamento atual'}),[]);
});
