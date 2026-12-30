import { Router } from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import { hashSessionToken, normalizeEmail } from './auth.js';
import { PERMISSION_CATALOG, validatePermissions } from './profiles.js';

const fail=(status,message)=>Object.assign(new Error(message),{httpStatus:status});
const checkedName=value=>{
  const name=String(value||'').trim();
  if(!name||name.length>100)throw fail(400,'Informe um nome de até 100 caracteres.');
  return name;
};
const permissions=value=>{
  try{return validatePermissions(value)}catch(error){throw fail(400,error.message)}
};
const validId=id=>/^\d+$/.test(String(id))&&Number.isSafeInteger(Number(id))&&Number(id)>0;
const profileColumns='id,name,description,permissions,created_at AS "createdAt"';
const userColumns='u.id,u.email,u.display_name AS name,m.role,m.active,m.created_at AS "createdAt"';
const handle=fn=>async(req,res,next)=>{
  try{await fn(req,res)}catch(error){
    if(error.httpStatus)return res.status(error.httpStatus).json({error:error.message});
    if(error.code==='23505')return res.status(409).json({error:'Já existe um registro com esse nome ou e-mail.'});
    if(error.code==='23503')return res.status(409).json({error:'O perfil está vinculado ou não existe.'});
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
    if(!row.available)throw fail(409,'Mantenha pelo menos uma conta ativa com gestão de acesso.');
    await client.query('COMMIT');
    return result;
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
  finally{client.release()}
}

export function createAccessRouter(pool,requireAdmin){
  const router=Router();
  router.use(['/users','/profiles','/invites'],requireAdmin);
  router.get('/users',handle(async(_req,res)=>{
    const {rows}=await pool.query(`SELECT ${userColumns} FROM tenant_members m
      JOIN public.app_users u ON u.id=m.user_id ORDER BY m.created_at,u.id`);
    res.json(rows);
  }));
  // The returned token is shown once to the inviter and is stored only as a hash.
  router.post('/invites',handle(async(req,res)=>{
    const email=normalizeEmail(req.body?.email),role=String(req.body?.role||'');
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw fail(400,'Informe um e-mail válido.');
    const token=randomBytes(32).toString('base64url');
    await transaction(pool,async client=>{
      if(!(await client.query('SELECT 1 FROM tenant_profiles WHERE id=$1',[role])).rowCount)throw fail(400,'Escolha um perfil válido.');
      if((await client.query('SELECT 1 FROM tenant_members m JOIN public.app_users u ON u.id=m.user_id WHERE u.email=$1',[email])).rowCount)
        throw fail(409,'Esta conta já pertence ao espaço.');
      await client.query('DELETE FROM tenant_invites WHERE email=$1',[email]);
      await client.query(`INSERT INTO tenant_invites (id,tenant_id,email,role,token_hash,expires_at)
        VALUES ($1,current_setting('app.tenant_id')::uuid,$2,$3,$4,now()+interval '7 days')`,[randomUUID(),email,role,hashSessionToken(token)]);
    });
    res.status(201).json({token});
  }));
  router.get('/invites',handle(async(_req,res)=>{
    const {rows}=await pool.query(`SELECT id,email,role,expires_at AS "expiresAt" FROM tenant_invites
      WHERE expires_at>now() ORDER BY created_at DESC`);
    res.json(rows);
  }));
  router.delete('/invites/:id',handle(async(req,res)=>{
    const result=await pool.query('DELETE FROM tenant_invites WHERE id=$1',[req.params.id]);
    if(!result.rowCount)throw fail(404,'Convite não encontrado.');
    res.status(204).end();
  }));
  router.patch('/users/:id',handle(async(req,res)=>{
    if(!validId(req.params.id))throw fail(400,'Usuário inválido.');
    const {role,active}=req.body||{};
    if(role===undefined&&active===undefined)throw fail(400,'Informe o perfil ou o acesso.');
    if(active!==undefined&&typeof active!=='boolean')throw fail(400,'Status inválido.');
    if(Number(req.params.id)===Number(req.authUser.id)&&active===false)throw fail(409,'Você não pode desativar seu próprio acesso.');
    await transaction(pool,async client=>{
      if(role!==undefined&&!(await client.query('SELECT 1 FROM tenant_profiles WHERE id=$1',[role])).rowCount)throw fail(400,'Escolha um perfil válido.');
      const result=await client.query('UPDATE tenant_members SET role=COALESCE($1,role),active=COALESCE($2,active) WHERE user_id=$3 RETURNING user_id',[role??null,active??null,req.params.id]);
      if(!result.rowCount)throw fail(404,'Usuário não encontrado.');
    });
    res.status(204).end();
  }));
  router.delete('/users/:id',handle(async(req,res)=>{
    if(!validId(req.params.id))throw fail(400,'Usuário inválido.');
    if(Number(req.params.id)===Number(req.authUser.id))throw fail(409,'Você não pode remover seu próprio acesso.');
    await transaction(pool,async client=>{
      if(!(await client.query('DELETE FROM tenant_members WHERE user_id=$1',[req.params.id])).rowCount)throw fail(404,'Usuário não encontrado.');
    });
    res.status(204).end();
  }));
  router.get('/profiles',handle(async(_req,res)=>{
    const {rows}=await pool.query(`SELECT p.id,p.name,p.description,p.permissions,p.created_at AS "createdAt",
      (SELECT count(*)::int FROM tenant_members m WHERE m.role=p.id) AS "userCount"
      FROM tenant_profiles p ORDER BY p.created_at,p.id`);
    res.json({profiles:rows,catalog:PERMISSION_CATALOG});
  }));
  router.post('/profiles',handle(async(req,res)=>{
    const name=checkedName(req.body?.name),description=String(req.body?.description||'').trim().slice(0,300),perms=permissions(req.body?.permissions);
    const row=await transaction(pool,async client=>(await client.query(`INSERT INTO tenant_profiles (tenant_id,id,name,description,permissions)
      VALUES (current_setting('app.tenant_id')::uuid,$1,$2,$3,$4) RETURNING ${profileColumns}`,[randomUUID(),name,description,perms])).rows[0]);
    res.status(201).json(row);
  }));
  router.patch('/profiles/:id',handle(async(req,res)=>{
    const body=req.body||{},fields=[],values=[];
    const add=(column,value)=>{values.push(value);fields.push(column+'=$'+values.length)};
    if(body.name!==undefined)add('name',checkedName(body.name));
    if(body.description!==undefined)add('description',String(body.description||'').trim().slice(0,300));
    if(body.permissions!==undefined)add('permissions',permissions(body.permissions));
    if(!fields.length)throw fail(400,'Nenhuma alteração enviada.');
    const row=await transaction(pool,async client=>{
      const result=await client.query('UPDATE tenant_profiles SET '+fields.join(',')+' WHERE id=$'+(values.length+1)+' RETURNING '+profileColumns,[...values,req.params.id]);
      if(!result.rowCount)throw fail(404,'Perfil não encontrado.');
      return result.rows[0];
    });
    res.json(row);
  }));
  router.delete('/profiles/:id',handle(async(req,res)=>{
    await transaction(pool,async client=>{
      if((await client.query('SELECT 1 FROM tenant_members WHERE role=$1 UNION ALL SELECT 1 FROM tenant_invites WHERE role=$1 LIMIT 1',[req.params.id])).rowCount)
        throw fail(409,'Reatribua os usuários e convites deste perfil antes de excluí-lo.');
      if(!(await client.query('DELETE FROM tenant_profiles WHERE id=$1',[req.params.id])).rowCount)throw fail(404,'Perfil não encontrado.');
    });
    res.status(204).end();
  }));
  return router;
}
