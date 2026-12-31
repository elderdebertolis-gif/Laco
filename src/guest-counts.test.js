import test from 'node:test';
import assert from 'node:assert/strict';
import { buffetSummary, countsForBuffet, guestLabel } from './guest-counts.js';

test('crianças ocupam lugar e o buffet considera idade e exceções',()=>{
  const guests=[
    {name:'Adulto',guestType:'adult',status:'confirmed'},
    {name:'Bebê',guestType:'child',age:0,status:'confirmed'},
    {name:'Cinco',guestType:'child',age:5,status:'confirmed'},
    {name:'Seis',guestType:'child',age:6,status:'confirmed'},
    {name:'Exceção',guestType:'child',age:4,buffetIncluded:true,status:'confirmed'},
    {name:'Isento',guestType:'child',age:8,buffetIncluded:false,status:'confirmed'},
    {name:'Aguardando',guestType:'child',age:9,status:'pending'},
  ];
  assert.deepEqual(buffetSummary(guests),{confirmed:6,included:3,excluded:3});
  assert.equal(countsForBuffet(guests[1]),false);
  assert.equal(guestLabel(guests[1]),'Bebê (0 anos)');
});
