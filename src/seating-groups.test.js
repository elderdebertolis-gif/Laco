import test from 'node:test';
import assert from 'node:assert/strict';
import { seatingGroups, occupiedSeats, seatsNeeded, suggestedTable } from './seating-groups.js';

test('convites incluem filhos na ocupação e indicam grupos divididos',()=>{
  const groups=seatingGroups([
    {id:1,invitationGroup:'a',name:'Cezar',status:'confirmed',tableId:'1'},
    {id:2,invitationGroup:'a',name:'Larissa',status:'confirmed',tableId:null},
    {id:3,invitationGroup:'a',name:'Lia',guestType:'child',age:4,status:'confirmed',tableId:null},
    {id:4,invitationGroup:'b',name:'Outro',status:'declined',tableId:null},
  ],{firstName:'Sherline',secondName:'Elder',firstTableId:2,secondTableId:2});
  assert.equal(groups.length,2);
  assert.equal(groups[0].tableId,'2');
  assert.equal(groups[1].split,true);
  assert.equal(occupiedSeats(groups,1),1);
  assert.equal(occupiedSeats(groups,2),2);
  assert.equal(seatsNeeded(groups[1],1),2);
  assert.equal(seatsNeeded(groups[1],2),3);
});

test('sugere a mesa existente apenas quando há lugares para reunir o grupo',()=>{
  const groups=seatingGroups([
    {id:1,invitationGroup:'a',name:'Ana',status:'confirmed',tableId:'1'},
    {id:2,invitationGroup:'a',name:'Bruno',status:'confirmed',tableId:null},
    {id:3,invitationGroup:'b',name:'Clara',status:'confirmed',tableId:'1'},
  ],{});
  assert.equal(suggestedTable(groups[0],[{id:1,seats:3}],groups).id,1);
  assert.equal(suggestedTable(groups[0],[{id:1,seats:2}],groups),null);
  assert.equal(suggestedTable({...groups[0],seats:['1','2']},[{id:1,seats:4}],groups),null);
});
