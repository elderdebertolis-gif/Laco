import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { createUser, hashPassword, normalizeEmail, validateAccount } from './auth.js';
import { PERMISSION_CATALOG, validatePermissions } from './profiles.js';

const fail=(status,message)=>Object.assign(new Error(message),{httpStatus:status});
const userColumns='id,email,display_name AS name,role,is_active AS active,created_at AS "createdAt"';
const profileColumns='id,name,description,permissions,created_at AS "createdAt"';
const validId=id=>Number.isSafeInteger(Number(id))&&Number(id)>0;
const validEmail=email=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<=254;
function checkedName(value){
  const name=String(value||'').trim();
  if(!name||name.length>100)throw fail(400,'Informe um nome de até 100 caracteres.');
  return name;
}
function checkedPermissions(value){
  try{return validatePermissions(value)}catch(error){throw fail(400,error.message)}
}
async function transaction(pool,operation){
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('laco-access-management'))");
    const result=await operation(client);
    const {rows:[row]}=await client.query("SELECT EXISTS(SELECT 1 FROM app_users u JOIN app_profiles p ON p.id=u.role WHERE u.is_active AND 'access.manage'=ANY(p.permissions)) AS available");
    if(!row.available)throw fail(409,'Mantenha pelo menos uma conta ativa com permissão para gerenciar acessos.');
    await client.query('COMMIT');
    return result;
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
  finally{client.release()}
}
const handle=fn=>async(req,res,next)=>{
  try{await fn(req,res)}catch(error){
    if(error.httpStatus)return res.status(error.httpStatus).json({error:error.message});
    if(error.code==='23505')return res.status(409).json({error:'Já existe um registro com esse nome ou e-mail.'});
    if(error.code==='23503')return res.status(409).json({error:'O perfil está vinculado a uma conta ou não existe.'});
    next(error);
  }
};

export function createAccessRouter(pool,requireAdmin){
  const router=Router();
  router.use(['/users','/profiles'],requireAdmin);
  router.get('/users',handle(async(_req,res)=>{
    const {rows}=await pool.query('SELECT '+userColumns+' FROM app_users ORDER BY created_at,id');
    res.json(rows);
  }));
  router.get('/users/:id',handle(async(req,res)=>{
    if(!validId(req.params.id))throw fail(400,'Usuário inválido.');
    const {rows:[row]}=await pool.query('SELECT '+userColumns+' FROM app_users WHERE id=$1',[req.params.id]);
    if(!row)throw fail(404,'Usuário não encontrado.');
    res.json(row);
  }));
  router.post('/users',handle(async(req,res)=>{
    const name=checkedName(req.body?.name),email=normalizeEmail(req.body?.email),password=req.body?.password;
    try{validateAccount(email,password)}catch(error){throw fail(400,error.message)}
    const role=String(req.body?.role||'');
    const row=await transaction(pool,async client=>{
      if(!(await client.query('SELECT 1 FROM app_profiles WHERE id=$1',[role])).rowCount)throw fail(400,'Escolha um perfil válido.');
      try{return await createUser(client,email,password,{name,role})}
      catch(error){if(error.message.includes('Já existe'))throw fail(409,error.message);throw error}
    });
    res.status(201).json(row);
  }));
  router.patch('/users/:id',handle(async(req,res)=>{
    if(!validId(req.params.id))throw fail(400,'Usuário inválido.');
    const id=Number(req.params.id),body=req.body||{},fields=[],values=[];
    const add=(column,value)=>{values.push(value);fields.push(column+'=$'+values.length)};
    if(body.name!==undefined)add('display_name',checkedName(body.name));
    if(body.email!==undefined){const email=normalizeEmail(body.email);if(!validEmail(email))throw fail(400,'Informe um e-mail válido.');add('email',email)}
    if(body.role!==undefined)add('role',String(body.role));
    if(body.active!==undefined){if(typeof body.active!=='boolean')throw fail(400,'Status inválido.');if(id===Number(req.authUser.id)&&!body.active)throw fail(409,'Você não pode desativar sua própria conta.');add('is_active',body.active)}
    if(!fields.length)throw fail(400,'Nenhuma alteração enviada.');
    const row=await transaction(pool,async client=>{
      if(body.role!==undefined&&!(await client.query('SELECT 1 FROM app_profiles WHERE id=$1',[String(body.role)])).rowCount)throw fail(400,'Escolha um perfil válido.');
      const result=await client.query('UPDATE app_users SET '+fields.join(',')+' WHERE id=$'+(values.length+1)+' RETURNING '+userColumns,[...values,id]);
      if(!result.rowCount)throw fail(404,'Usuário não encontrado.');
      if(body.active===false)await client.query('DELETE FROM app_sessions WHERE user_id=$1',[id]);
      return result.rows[0];
    });
    res.json(row);
  }));
  router.delete('/users/:id',handle(async(req,res)=>{
    if(!validId(req.params.id))throw fail(400,'Usuário inválido.');
    if(Number(req.params.id)===Number(req.authUser.id))throw fail(409,'Você não pode excluir sua própria conta.');
    await transaction(pool,async client=>{
      if(!(await client.query('DELETE FROM app_users WHERE id=$1',[req.params.id])).rowCount)throw fail(404,'Usuário não encontrado.');
    });
    res.status(204).end();
  }));
  router.post('/users/:id/password',handle(async(req,res)=>{
    if(!validId(req.params.id))throw fail(400,'Usuário inválido.');
    if(Number(req.params.id)===Number(req.authUser.id))throw fail(409,'Use a troca de senha da sua conta.');
    const password=req.body?.password;
    if(typeof password!=='string'||password.length<12||password.length>128)throw fail(400,'A senha precisa ter entre 12 e 128 caracteres.');
    const hash=await hashPassword(password);
    await transaction(pool,async client=>{
      if(!(await client.query('UPDATE app_users SET password_hash=$1 WHERE id=$2',[hash,req.params.id])).rowCount)throw fail(404,'Usuário não encontrado.');
      await client.query('DELETE FROM app_sessions WHERE user_id=$1',[req.params.id]);
    });
    res.status(204).end();
  }));
  router.get('/profiles',handle(async(_req,res)=>{
    const {rows}=await pool.query('SELECT '+profileColumns+', (SELECT count(*)::int FROM app_users u WHERE u.role=p.id) AS "userCount" FROM app_profiles p ORDER BY created_at,id');
    res.json({profiles:rows,catalog:PERMISSION_CATALOG});
  }));
  router.get('/profiles/:id',handle(async(req,res)=>{
    const {rows:[row]}=await pool.query('SELECT '+profileColumns+' FROM app_profiles WHERE id=$1',[req.params.id]);
    if(!row)throw fail(404,'Perfil não encontrado.');
    res.json(row);
  }));
  router.post('/profiles',handle(async(req,res)=>{
    const name=checkedName(req.body?.name),description=String(req.body?.description||'').trim().slice(0,300),permissions=checkedPermissions(req.body?.permissions);
    const row=await transaction(pool,async client=>(await client.query('INSERT INTO app_profiles (id,name,description,permissions) VALUES ($1,$2,$3,$4) RETURNING '+profileColumns,[randomUUID(),name,description,permissions])).rows[0]);
    res.status(201).json(row);
  }));
  router.patch('/profiles/:id',handle(async(req,res)=>{
    const body=req.body||{},fields=[],values=[];
    const add=(column,value)=>{values.push(value);fields.push(column+'=$'+values.length)};
    if(body.name!==undefined)add('name',checkedName(body.name));
    if(body.description!==undefined)add('description',String(body.description||'').trim().slice(0,300));
    if(body.permissions!==undefined)add('permissions',checkedPermissions(body.permissions));
    if(!fields.length)throw fail(400,'Nenhuma alteração enviada.');
    const row=await transaction(pool,async client=>{
      const result=await client.query('UPDATE app_profiles SET '+fields.join(',')+' WHERE id=$'+(values.length+1)+' RETURNING '+profileColumns,[...values,req.params.id]);
      if(!result.rowCount)throw fail(404,'Perfil não encontrado.');
      return result.rows[0];
    });
    res.json(row);
  }));
  router.delete('/profiles/:id',handle(async(req,res)=>{
    await transaction(pool,async client=>{
      const assigned=await client.query('SELECT 1 FROM app_users WHERE role=$1 LIMIT 1',[req.params.id]);
      if(assigned.rowCount)throw fail(409,'Reatribua os usuários deste perfil antes de excluí-lo.');
      if(!(await client.query('DELETE FROM app_profiles WHERE id=$1',[req.params.id])).rowCount)throw fail(404,'Perfil não encontrado.');
    });
    res.status(204).end();
  }));
  return router;
}
