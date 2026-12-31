import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

// Run only against a disposable local database and API.
test('casamentos isolados, convites e sessões', { skip: process.env.ALLOW_LOCAL_TENANCY_TESTS !== 'true' }, async () => {
  const base=process.env.TEST_API_URL || 'http://localhost:3001/api';
  if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL required for test cleanup');
  const db=new pg.Pool({connectionString:process.env.DATABASE_URL});
  const suffix=randomUUID();
  const emails=['a','b','partner'].map(x=>x+'-'+suffix+'@example.test');
  const password='Senha de teste 123456';
  async function call(path,{method='GET',body,token}={}){
    const response=await fetch(base+path,{method,headers:{
      'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),
    },...(body===undefined?{}:{body:JSON.stringify(body)})});
    const data=response.status===204?null:await response.json();
    return {status:response.status,data};
  }
  try {
    const register=async i=>{
      const r=await call('/auth/register',{method:'POST',body:{name:'Teste '+i,email:emails[i],password,spaceName:'Casamento '+i}});
      assert.equal(r.status,201,JSON.stringify(r.data));return r.data;
    };
    const a=await register(0),b=await register(1);
    assert.notEqual(a.user.tenantId,b.user.tenantId);
    const initial=await call('/bootstrap',{token:a.token});
    assert.equal(initial.data.tasks[0].actionKey,'invite-partner');
    assert.equal(initial.data.tasks[0].title,'Convidar seu amor para o site');
    const create=await call('/guests',{method:'POST',token:a.token,body:{name:'Convidado privado'}});
    assert.equal(create.status,201);
    const guest=create.data;
    const read=await call('/bootstrap',{token:b.token});
    assert.equal(read.status,200);assert.equal(read.data.guests.length,0);
    assert.equal((await call('/guests/'+guest.id,{method:'PATCH',token:b.token,body:{name:'Intruso'}})).status,404);
    assert.equal((await call('/guests/'+guest.id,{method:'DELETE',token:b.token})).status,404);
    const table=await call('/tables',{method:'POST',token:b.token,body:{name:'Mesa privada',seats:8}});
    assert.equal(table.status,201);
    const cross=await call('/guests/'+guest.id,{method:'PATCH',token:a.token,body:{tableId:table.data.id}});
    assert.ok(cross.status>=400,'cross-tenant references must fail');
    const rsvp=await call('/rsvp/'+guest.rsvpToken);
    assert.equal(rsvp.status,200);assert.equal(rsvp.data.name,'Convidado privado');
    assert.equal((await call('/rsvp/'+guest.rsvpToken,{method:'PATCH',body:{status:'confirmed'}})).status,200);
    const decision=await call('/decisions',{method:'POST',token:a.token,body:{
      title:'Local',options:[{name:'Paineiras',amount:550},{name:'Triton',amount:600}],chosenOption:0,
    }});
    assert.equal(decision.status,201);assert.equal(decision.data.chosenOption,null);
    const decisionPath='/decisions/'+decision.data.id;
    assert.equal((await call(decisionPath,{method:'PATCH',token:b.token,body:{title:'Intruso'}})).status,404);
    assert.equal((await call(decisionPath,{method:'PATCH',token:a.token,body:{chosenOption:1}})).data.chosenOption,1);
    const edited=await call(decisionPath,{method:'PATCH',token:a.token,body:{
      title:'Local da festa',category:'Recepção',dueDate:null,notes:'Atualizado',
      options:[{name:'Paineiras',amount:550},{name:'Triton',amount:650}],chosenOption:1,
    }});
    assert.equal(edited.status,200);assert.equal(edited.data.title,'Local da festa');
    assert.equal(edited.data.options[1].amount,650);assert.equal(edited.data.chosenOption,1);
    assert.equal((await call(decisionPath,{method:'PATCH',token:a.token,body:{chosenOption:null}})).data.chosenOption,null);
    assert.equal((await call(decisionPath,{method:'DELETE',token:b.token})).status,404);
    assert.equal((await call(decisionPath,{method:'DELETE',token:a.token})).status,204);
    const pdf=Buffer.from('%PDF-1.4\nDocumento de teste\n%%EOF');
    const upload=await fetch(base+'/documents?'+new URLSearchParams({fileName:'teste.pdf',title:'Contrato de teste',category:'Contrato'}),{
      method:'POST',headers:{Authorization:'Bearer '+a.token,'Content-Type':'application/pdf'},body:pdf,
    });
    assert.equal(upload.status,201,await upload.clone().text());
    const document=await upload.json(),docPath='/documents/'+document.id;
    assert.equal(document.category,'Contrato');
    assert.equal((await call(docPath,{method:'PATCH',token:b.token,body:{category:'Intruso'}})).status,404);
    assert.equal((await call(docPath,{method:'DELETE',token:b.token})).status,404);
    assert.equal((await call(docPath,{method:'PATCH',token:a.token,body:{category:'Comprovante'}})).data.category,'Comprovante');
    assert.equal((await call('/bootstrap',{token:a.token})).data.documents.find(d=>d.id===document.id).category,'Comprovante');
    const file=await fetch(base+docPath+'/file',{headers:{Authorization:'Bearer '+a.token}});
    assert.equal(file.status,200);assert.deepEqual(Buffer.from(await file.arrayBuffer()),pdf);
    assert.equal((await call(docPath,{method:'DELETE',token:a.token})).status,204);
    assert.equal((await call(docPath,{method:'DELETE',token:a.token})).status,404);
    const vendor=await call('/vendors',{method:'POST',token:a.token,body:{
      name:'Buffet de teste',category:'Buffet',status:'Contratado',contractAmount:6920,paidAmount:125,
    }});
    assert.equal(vendor.status,201,JSON.stringify(vendor.data));
    const planPath='/payment-plans/vendor/'+vendor.data.id;
    const financials={total:6920,openingPaid:125,method:'Pix',notes:'',pixKey:'pix-teste@example.test'};
    const installments=[
      {kind:'entry',amount:2000,dueDate:'2027-01-10',paid:true},
      {kind:'installment',amount:2397.50,dueDate:'2027-02-10',description:'Parcela 1/2'},
      {kind:'installment',amount:2397.50,dueDate:'2027-03-10',description:'Parcela 2/2'},
    ];
    assert.equal((await call(planPath,{method:'PATCH',token:b.token,body:{installments,financials}})).status,404);
    const saved=await call(planPath,{method:'PATCH',token:a.token,body:{installments,financials}});
    assert.equal(saved.status,200,JSON.stringify(saved.data));
    const finance=await call('/bootstrap',{token:a.token});
    const payments=finance.data.payments.filter(p=>p.vendorId===vendor.data.id);
    assert.equal(payments.length,3);
    assert.equal(Number(finance.data.vendors.find(v=>v.id===vendor.data.id).paidAmount),2125);
    assert.equal(finance.data.vendors.find(v=>v.id===vendor.data.id).pixKey,'pix-teste@example.test');
    assert.equal((await call(planPath,{method:'PATCH',token:a.token,body:{
      installments,financials:{...financials,pixKey:'x'.repeat(201)},
    }})).status,400);
    assert.equal(payments.filter(p=>p.paidAt).length,1);
    const pending=payments.filter(p=>!p.paidAt);
    const revised=pending.map(p=>({id:p.id,kind:'installment',amount:p.amount,dueDate:p.dueDate,description:p.description}));
    assert.equal((await call(planPath,{method:'PATCH',token:a.token,body:{installments:revised,financials}})).status,200);
    const after=await call('/bootstrap',{token:a.token});
    assert.equal(Number(after.data.vendors.find(v=>v.id===vendor.data.id).paidAmount),2125);
    assert.equal(after.data.payments.filter(p=>p.vendorId===vendor.data.id).length,3);
    const {pixKey:ignoredPixKey,...legacyFinancials}=financials;
    assert.equal((await call(planPath,{method:'PATCH',token:a.token,body:{installments:revised,financials:legacyFinancials}})).status,200);
    assert.equal((await call('/bootstrap',{token:a.token})).data.vendors.find(v=>v.id===vendor.data.id).pixKey,'pix-teste@example.test');
    assert.equal((await call(planPath,{method:'PATCH',token:a.token,body:{
      installments:[{kind:'installment',amount:9999,dueDate:'2027-04-10'}],financials,
    }})).status,400);
    const invite=await call('/invites',{method:'POST',token:a.token,body:{email:emails[2],role:'organizer'}});
    assert.equal(invite.status,201,JSON.stringify(invite.data));
    const accepted=await call('/auth/accept-invite',{method:'POST',body:{token:invite.data.token,name:'Parceiro',password}});
    assert.equal(accepted.status,201,JSON.stringify(accepted.data));
    assert.equal(accepted.data.user.tenantId,a.user.tenantId);
    assert.equal((await call('/bootstrap',{token:accepted.data.token})).data.guests[0].status,'confirmed');
    assert.equal((await call('/invites',{token:accepted.data.token})).status,403);
    assert.equal((await call('/auth/accept-invite',{method:'POST',body:{token:invite.data.token,name:'Parceiro',password}})).status,404);
    assert.equal((await call('/auth/switch',{method:'POST',token:b.token,body:{tenantId:a.user.tenantId}})).status,403);
    assert.equal((await call('/users',{token:b.token})).data.length,1);
    assert.equal((await call('/users',{token:a.token})).data.length,2);
    const inviteB=await call('/invites',{method:'POST',token:b.token,body:{email:emails[2],role:'viewer'}});
    assert.equal(inviteB.status,201);
    const joinB=await call('/auth/accept-invite',{method:'POST',body:{token:inviteB.data.token,password}});
    assert.equal(joinB.status,201);
    const switched=await call('/auth/switch',{method:'POST',token:joinB.data.token,body:{tenantId:a.user.tenantId}});
    assert.equal(switched.status,200);assert.equal(switched.data.user.tenantId,a.user.tenantId);
    assert.equal((await call('/auth/session',{token:joinB.data.token})).status,401);
  } finally {
    // Restrict deletion to the unique accounts created by this test.
    await db.query(`DELETE FROM tenants WHERE id IN
      (SELECT m.tenant_id FROM tenant_members m JOIN app_users u ON u.id=m.user_id WHERE u.email=ANY($1))`,[emails]);
    await db.query('DELETE FROM app_users WHERE email=ANY($1)',[emails]);
    await db.end();
  }
});
