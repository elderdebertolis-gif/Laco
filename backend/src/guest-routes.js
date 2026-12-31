import { Router } from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import { lockSeating, seatInvitation } from './seating.js';

const fields={name:'name',group:'group_name',status:'status',diet:'diet',
  phone:'phone',accessibility:'accessibility',rsvpDeadline:'rsvp_deadline',
  guestType:'guest_type',age:'age',buffetIncluded:'buffet_included',isGodparent:'is_godparent'};
const fail=(status,message)=>Object.assign(new Error(message),{httpStatus:status});
const validId=id=>/^\d+$/.test(String(id))&&Number.isSafeInteger(Number(id))&&Number(id)>0;
const validAge=age=>Number.isInteger(age)&&age>=0&&age<=120;
const validBuffet=value=>value===null||typeof value==='boolean';
const handle=fn=>async(req,res,next)=>{
  try{await fn(req,res)}catch(error){
    if(error.httpStatus)return res.status(error.httpStatus).json({error:error.message});
    next(error);
  }
};

async function invitationGroup(client,linkedId,ownId){
  if(linkedId===null||linkedId==='')return {id:randomUUID(),existing:false};
  if(!validId(linkedId)||String(linkedId)===String(ownId))throw fail(400,'Escolha outro convidado para vincular.');
  const {rows}=await client.query('SELECT invitation_group,status FROM guests WHERE id=$1',[linkedId]);
  if(!rows.length)throw fail(404,'Convidado não encontrado neste espaço.');
  return {id:rows[0].invitation_group,status:rows[0].status,existing:true};
}

export function createGuestRouter(pool,columns){
  const router=Router();
  const save=creating=>handle(async(req,res)=>{
    if(!creating&&!validId(req.params.id))throw fail(400,'Convidado inválido.');
    const body=req.body||{};
    if(body.name!==undefined&&(typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>150))
      throw fail(400,'Informe um nome de até 150 caracteres.');
    if(body.additionalGuestName!==undefined&&(typeof body.additionalGuestName!=='string'||body.additionalGuestName.trim().length>150))
      throw fail(400,'Informe um nome de acompanhante de até 150 caracteres.');
    const additionalName=body.additionalGuestName?.trim();
    if(body.guestType!==undefined&&!['adult','child'].includes(body.guestType))throw fail(400,'Tipo de convidado inválido.');
    if(body.age!==undefined&&body.age!==null&&!validAge(body.age))throw fail(400,'Informe uma idade válida em anos.');
    if(body.buffetIncluded!==undefined&&!validBuffet(body.buffetIncluded))throw fail(400,'Opção de buffet inválida.');
    if(body.isGodparent!==undefined&&typeof body.isGodparent!=='boolean')throw fail(400,'Marcação de padrinho ou madrinha inválida.');
    if(body.additionalIsGodparent!==undefined&&typeof body.additionalIsGodparent!=='boolean')throw fail(400,'Marcação do acompanhante inválida.');
    for(const [key,max] of [['additionalPhone',100],['additionalDiet',500],['additionalAccessibility',2000]]){
      if(body[key]!==undefined&&(typeof body[key]!=='string'||body[key].length>max))throw fail(400,'Revise os dados do acompanhante.');
    }
    const children=body.children??[];
    if(!Array.isArray(children)||children.length>50||children.some(child=>
      !child||typeof child.name!=='string'||!child.name.trim()||child.name.trim().length>150||
      !validAge(child.age)||(child.buffetIncluded!==undefined&&!validBuffet(child.buffetIncluded))||
      (child.isGodparent!==undefined&&typeof child.isGodparent!=='boolean')))
      throw fail(400,'Informe nome e idade válidos para cada criança.');
    if(body.status!==undefined&&!['pending','confirmed','declined'].includes(body.status))
      throw fail(400,'Confirmação inválida.');
    if(creating&&!body.name)throw fail(400,'Informe o nome do convidado.');
    const client=await pool.connect();
    try{
      await client.query('BEGIN');
      await client.query("SELECT pg_advisory_xact_lock(hashtext('guest-groups:' || current_setting('app.tenant_id')))");
      await lockSeating(client);
      if(body.guestType!==undefined||body.age!==undefined||creating){
        const current=creating?{}:(await client.query('SELECT guest_type,age FROM guests WHERE id=$1',[req.params.id])).rows[0];
        if(!current)throw fail(404,'Convidado não encontrado.');
        const type=body.guestType??current.guest_type??'adult';
        const age=body.age===undefined?current.age:body.age;
        if(type==='child'&&!validAge(age))throw fail(400,'Informe a idade da criança.');
        if(type==='adult'&&body.guestType==='adult'){body.age=null;body.buffetIncluded=null}
      }
      let entries=Object.entries(fields).filter(([key])=>body[key]!==undefined)
        .map(([key,column])=>[column,key==='name'?body[key].trim():body[key]]);
      let linked;
      if(body.linkToGuestId!==undefined||creating){
        linked=await invitationGroup(client,body.linkToGuestId??null,creating?null:req.params.id);
        entries.push(['invitation_group',linked.id]);
        if(linked.existing){
          entries=entries.filter(([column])=>column!=='status');
          entries.push(['status',linked.status]);
        }
      }
      // Preserve the table when a person is added to an already seated invitation.
      let existingGroup=linked?.existing?linked.id:null;
      if(!linked&&!creating){
        const current=await client.query('SELECT invitation_group FROM guests WHERE id=$1',[req.params.id]);
        existingGroup=current.rows[0]?.invitation_group||null;
      }
      let existingTable=null;
      if(existingGroup&&(linked?.existing||additionalName||children.length)){
        const seats=await client.query("SELECT table_id FROM guests WHERE invitation_group=$1 AND status='confirmed'",[existingGroup]);
        const ids=seats.rows.map(row=>row.table_id);
        if(ids.length&&ids.every(id=>id!=null&&String(id)===String(ids[0])))existingTable=ids[0];
      }
      if(creating)entries.push(['rsvp_token',randomBytes(24).toString('hex')]);
      if(!entries.length&&!additionalName&&!children.length&&body.tableId===undefined)throw fail(400,'Nenhuma alteração enviada.');
      const values=entries.map(([,value])=>value);
      const sql=creating?`INSERT INTO guests (${entries.map(([column])=>column).join(',')})
        VALUES (${values.map((_,i)=>'$'+(i+1)).join(',')}) RETURNING ${columns}`:
        entries.length?`UPDATE guests SET ${entries.map(([column],i)=>column+'=$'+(i+1)).join(',')}
        WHERE id=$${values.length+1} RETURNING ${columns}`:`SELECT ${columns} FROM guests WHERE id=$1`;
      if(!creating)values.push(req.params.id);
      const result=await client.query(sql,values);
      if(!result.rowCount)throw fail(404,'Convidado não encontrado.');
      const guest=result.rows[0];
      if(body.status!==undefined&&!linked?.existing){
        await client.query(`UPDATE guests SET status=$1,table_id=CASE WHEN $1='confirmed' THEN table_id ELSE NULL END
          WHERE invitation_group=$2`,[body.status,guest.invitationGroup]);
        if(body.status!=='confirmed')guest.tableId=null;
      }
      if(additionalName){
        await client.query(`INSERT INTO guests (name,group_name,status,invitation_group,rsvp_deadline,rsvp_token,is_godparent,phone,diet,accessibility)
          SELECT $1,group_name,status,invitation_group,rsvp_deadline,$2,$4,$5,$6,$7 FROM guests WHERE id=$3`,
        [additionalName,randomBytes(24).toString('hex'),result.rows[0].id,body.additionalIsGodparent??false,
          body.additionalPhone||'',body.additionalDiet||'—',body.additionalAccessibility||'']);
      }
      for(const child of children){
        await client.query(`INSERT INTO guests
          (name,group_name,status,invitation_group,rsvp_deadline,rsvp_token,guest_type,age,buffet_included,is_godparent)
          SELECT $1,group_name,status,invitation_group,rsvp_deadline,$2,'child',$3,$4,$6 FROM guests WHERE id=$5`,
        [child.name.trim(),randomBytes(24).toString('hex'),child.age,child.buffetIncluded??null,result.rows[0].id,child.isGodparent??false]);
      }
      if(body.tableId!==undefined){
        await seatInvitation(client,guest.invitationGroup,body.tableId);
        guest.tableId=body.tableId;
      }else if(existingTable!=null){
        await seatInvitation(client,guest.invitationGroup,existingTable);
      }
      await client.query('COMMIT');
      res.status(creating?201:200).json(result.rows[0]);
    }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
    finally{client.release()}
  });
  router.post('/guests',save(true));
  router.patch('/guests/:id',save(false));
  router.delete('/guests/:id',handle(async(req,res)=>{
    if(!validId(req.params.id))throw fail(400,'Convidado inválido.');
    const result=await pool.query('DELETE FROM guests WHERE id=$1',[req.params.id]);
    if(!result.rowCount)throw fail(404,'Convidado não encontrado.');
    res.status(204).end();
  }));
  return router;
}

// A response applies to the invitation. Dietary information remains per person.
export async function saveRsvp(pool,token,{status,diet,accessibility,plusOneName,people}){
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('guest-groups:' || current_setting('app.tenant_id')))");
    await lockSeating(client);
    const {rows:[guest]}=await client.query(`SELECT id,name,invitation_group,group_name,rsvp_deadline
      FROM guests WHERE rsvp_token=$1`,[token]);
    if(!guest){await client.query('ROLLBACK');return null}
    if(people!==undefined){
      if(!Array.isArray(people)||people.length>100||new Set(people.map(p=>String(p?.id))).size!==people.length||
        people.some(p=>!validId(p?.id)||typeof p.diet!=='string'||p.diet.length>500||
          typeof p.accessibility!=='string'||p.accessibility.length>2000))
        throw fail(400,'Revise os dados dos convidados.');
      const members=await client.query('SELECT id FROM guests WHERE invitation_group=$1',[guest.invitation_group]);
      const ids=new Set(members.rows.map(p=>String(p.id)));
      if(people.some(p=>!ids.has(String(p.id))))throw fail(400,'Pessoa fora deste convite.');
      for(const person of people)await client.query(`UPDATE guests SET diet=$1,accessibility=$2
        WHERE id=$3 AND invitation_group=$4`,[person.diet||'—',person.accessibility,person.id,guest.invitation_group]);
    }else{
      // Older RSVP pages submit details for the person whose link was opened.
      await client.query('UPDATE guests SET diet=$1,accessibility=$2 WHERE id=$3',[diet,accessibility,guest.id]);
    }
    await client.query(`UPDATE guests SET status=$1,table_id=CASE WHEN $1='declined' THEN NULL ELSE table_id END
      WHERE invitation_group=$2`,[status,guest.invitation_group]);
    const name=typeof plusOneName==='string'?plusOneName.trim():'';
    if(guest&&status==='confirmed'&&name&&name.length<=150){
      const exists=await client.query('SELECT 1 FROM guests WHERE invitation_group=$1 AND lower(btrim(name))=lower($2)',[guest.invitation_group,name]);
      if(!exists.rowCount)await client.query(`INSERT INTO guests (name,group_name,status,invitation_group,rsvp_deadline,rsvp_token)
        VALUES ($1,$2,'confirmed',$3,$4,$5)`,[name,guest.group_name,guest.invitation_group,guest.rsvp_deadline,randomBytes(24).toString('hex')]);
    }
    await client.query('COMMIT');
    return {name:guest.name,status};
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
  finally{client.release()}
}
