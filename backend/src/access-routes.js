import { Router } from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import { hashSessionToken, normalizeEmail } from './auth.js';
import { ORGANIZER_TYPES } from './profiles.js';

const fail=(status,message)=>Object.assign(new Error(message),{httpStatus:status});
const validId=id=>/^\d+$/.test(String(id))&&Number.isSafeInteger(Number(id))&&Number(id)>0;
const organizerType=value=>{
  if(!ORGANIZER_TYPES.has(value))throw fail(400,'Escolha Noivos ou Staff / organização.');
  return value;
};
const handle=fn=>async(req,res,next)=>{
  try{await fn(req,res)}catch(error){
    if(error.httpStatus)return res.status(error.httpStatus).json({error:error.message});
    if(error.code==='23505')return res.status(409).json({error:'Este e-mail já está cadastrado.'});
    next(error);
  }
};

async function transaction(pool,operation){
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext(current_setting('app.tenant_id')))");
    const result=await operation(client);
    const {rows:[row]}=await client.query(`SELECT EXISTS(SELECT 1 FROM tenant_members m
      JOIN tenant_profiles p ON p.id=m.role JOIN public.app_users u ON u.id=m.user_id
      WHERE m.active AND u.is_active AND 'access.manage'=ANY(p.permissions)) AS available`);
    if(!row.available)throw fail(409,'Mantenha pelo menos uma pessoa ativa com acesso à gestão de organizadores.');
    await client.query('COMMIT');
    return result;
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
  finally{client.release()}
}

export function createAccessRouter(pool,requireAdmin){
  const router=Router();
  router.use(['/organizers','/users','/profiles','/invites'],requireAdmin);
  router.get(['/organizers','/users'],handle(async(_req,res)=>{
    const {rows}=await pool.query(`SELECT u.id,u.email,u.display_name AS name,m.role,m.active,
      m.organizer_type AS "organizerType",m.created_at AS "createdAt"
      FROM tenant_members m JOIN public.app_users u ON u.id=m.user_id ORDER BY m.created_at,u.id`);
    res.json(rows);
  }));
  // Tokens are shown once and stored only as hashes.
  router.post('/invites',handle(async(req,res)=>{
    const email=normalizeEmail(req.body?.email);
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw fail(400,'Informe um e-mail válido.');
    const type=req.body?.organizerType===undefined?'staff':organizerType(req.body.organizerType);
    // Accept an existing role from older clients while new clients use the two organizer types.
    const role=req.body?.organizerType===undefined&&req.body?.role?String(req.body.role):type;
    const token=randomBytes(32).toString('base64url');
    await transaction(pool,async client=>{
      if(!(await client.query('SELECT 1 FROM tenant_profiles WHERE id=$1',[role])).rowCount)throw fail(400,'Tipo de organizador inválido.');
      if((await client.query('SELECT 1 FROM tenant_members m JOIN public.app_users u ON u.id=m.user_id WHERE u.email=$1',[email])).rowCount)
        throw fail(409,'Esta conta já pertence ao espaço.');
      await client.query('DELETE FROM tenant_invites WHERE email=$1',[email]);
      await client.query(`INSERT INTO tenant_invites (id,tenant_id,email,role,organizer_type,token_hash,expires_at)
        VALUES ($1,current_setting('app.tenant_id')::uuid,$2,$3,$4,$5,now()+interval '7 days')`,
      [randomUUID(),email,role,type,hashSessionToken(token)]);
    });
    res.status(201).json({token});
  }));
  router.get('/invites',handle(async(_req,res)=>{
    const {rows}=await pool.query(`SELECT id,email,role,organizer_type AS "organizerType",expires_at AS "expiresAt"
      FROM tenant_invites WHERE expires_at>now() ORDER BY created_at DESC`);
    res.json(rows);
  }));
  router.delete('/invites/:id',handle(async(req,res)=>{
    const result=await pool.query('DELETE FROM tenant_invites WHERE id=$1',[req.params.id]);
    if(!result.rowCount)throw fail(404,'Convite não encontrado.');
    res.status(204).end();
  }));
  router.patch(['/organizers/:id','/users/:id'],handle(async(req,res)=>{
    if(!validId(req.params.id))throw fail(400,'Organizador inválido.');
    const {organizerType:requested,active}=req.body||{};
    if(requested===undefined&&active===undefined)throw fail(400,'Informe o tipo ou o acesso.');
    if(requested!==undefined)organizerType(requested);
    if(active!==undefined&&typeof active!=='boolean')throw fail(400,'Status inválido.');
    if(Number(req.params.id)===Number(req.authUser.id)&&active===false)throw fail(409,'Você não pode desativar seu próprio acesso.');
    await transaction(pool,async client=>{
      // Preserve legacy permissions when only the access status changes.
      const result=await client.query(`UPDATE tenant_members SET
        role=COALESCE($1,role),organizer_type=COALESCE($1,organizer_type),active=COALESCE($2,active)
        WHERE user_id=$3 RETURNING user_id`,[requested??null,active??null,req.params.id]);
      if(!result.rowCount)throw fail(404,'Organizador não encontrado.');
    });
    res.status(204).end();
  }));
  router.delete(['/organizers/:id','/users/:id'],handle(async(req,res)=>{
    if(!validId(req.params.id))throw fail(400,'Organizador inválido.');
    if(Number(req.params.id)===Number(req.authUser.id))throw fail(409,'Você não pode remover seu próprio acesso.');
    await transaction(pool,async client=>{
      if(!(await client.query('DELETE FROM tenant_members WHERE user_id=$1',[req.params.id])).rowCount)
        throw fail(404,'Organizador não encontrado.');
    });
    res.status(204).end();
  }));
  return router;
}
