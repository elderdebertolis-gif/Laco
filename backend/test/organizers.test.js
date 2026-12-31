import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Run against a disposable local API and database only.
test('espaço, noivos, organizadores e mesas permanecem isolados', {skip:process.env.ALLOW_LOCAL_TENANCY_TESTS!=='true'}, async()=>{
  const base=process.env.TEST_API_URL||'http://localhost:3001/api';
  const suffix=randomUUID(),password='Senha de teste 123456';
  async function call(path,method='GET',body,token){
    const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    const data=response.status===204?null:await response.json();
    return {status:response.status,data};
  }
  async function register(label){
    const result=await call('/auth/register','POST',{name:label,email:label+suffix+'@example.test',password,spaceName:'Espaço '+label});
    assert.equal(result.status,201,JSON.stringify(result.data));return result.data;
  }
  const a=await register('a'),b=await register('b');
  const space=await call('/space','PATCH',{spaceName:'Casamento de Ana e Rui',firstName:'Ana',secondName:'Rui'},a.token);
  assert.equal(space.status,200);
  const session=await call('/auth/session','GET',undefined,a.token);
  assert.equal(session.data.tenantName,'Casamento de Ana e Rui');
  const table=await call('/tables','POST',{name:'Mesa principal',seats:8},a.token);
  const other=await call('/tables','POST',{name:'Mesa externa',seats:8},b.token);
  assert.equal(table.status,201);assert.equal(other.status,201);
  assert.equal((await call('/couple-seating/first','PATCH',{tableId:Number(table.data.id)},a.token)).status,204);
  assert.equal((await call('/couple-seating/second','PATCH',{tableId:Number(other.data.id)},a.token)).status,400);
  const data=await call('/bootstrap','GET',undefined,a.token);
  assert.equal(data.data.couple.firstName,'Ana');assert.equal(data.data.couple.secondName,'Rui');
  assert.equal(data.data.couple.firstTableId,table.data.id);
  assert.equal((await call('/bootstrap','GET',undefined,b.token)).data.couple.firstName,'');
  assert.equal((await call('/tables/'+table.data.id,'DELETE',undefined,a.token)).status,204);
  assert.equal((await call('/bootstrap','GET',undefined,a.token)).data.couple.firstTableId,null);
  for(const type of ['couple','staff']){
    const invite=await call('/invites','POST',{email:type+suffix+'@example.test',organizerType:type},a.token);
    assert.equal(invite.status,201,JSON.stringify(invite.data));
    const accepted=await call('/auth/accept-invite','POST',{token:invite.data.token,name:type,password});
    assert.equal(accepted.status,201,JSON.stringify(accepted.data));
    assert.equal(accepted.data.user.organizerType,type);
    const access=await call('/organizers','GET',undefined,accepted.data.token);
    assert.equal(access.status,type==='couple'?200:403);
    if(type==='staff')assert.equal((await call('/space','PATCH',{spaceName:'Outro',firstName:'',secondName:''},accepted.data.token)).status,200);
  }
  assert.equal((await call('/invites','POST',{email:'invalid'+suffix+'@example.test',organizerType:'admin'},a.token)).status,400);
  const people=await call('/organizers','GET',undefined,a.token);
  assert.equal(people.data.length,3);
  assert.equal((await call('/organizers/'+a.user.id,'PATCH',{organizerType:'staff'},a.token)).status,204);
  assert.equal((await call('/organizers','GET',undefined,a.token)).status,403);
});
