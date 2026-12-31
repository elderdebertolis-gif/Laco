import express from 'express';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { randomBytes, randomUUID } from 'node:crypto';
import { access, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import path from 'node:path';
import { DEFAULT_WEDDING_TASKS, checklistDueDate } from './wedding-checklist.js';
import { createUser, DUMMY_PASSWORD_HASH, hashPassword, hashSessionToken, normalizeEmail, validateAccount, verifyPassword } from './auth.js';
import { can, DEFAULT_PROFILES } from './profiles.js';
import { createAccessRouter } from './access-routes.js';
import { createGuestRouter, saveRsvp } from './guest-routes.js';
import { seatCouple } from './seating.js';
import { createWeddingSiteRouter } from './wedding-site.js';
import { createTenant, migrateTenancy, tenantPool, withTenant } from './tenancy.js';
import { ensureChecklist } from './checklist-seed.js';

const { Pool } = pg;
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const pool = tenantPool(db);
const app = express();
const defaultAdminEmail = 'elder.debertolis@gmail.com';
const defaultAdminName = 'Elder Debertolis';
const supabaseUrl = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY || '';
const storageClient = supabaseUrl && supabaseSecretKey
  ? createClient(supabaseUrl, supabaseSecretKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } })
  : null;
const storageDriver = process.env.STORAGE_DRIVER || 'local';
const storageBucket = process.env.SUPABASE_STORAGE_BUCKET || 'wedding-documents';
const allowedOrigins = new Set(String(process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map(value => value.trim()).filter(Boolean));
const localFirstUserSetup = process.env.NODE_ENV === 'development' && process.env.LOCAL_FIRST_USER_SETUP === 'true';
app.set('trust proxy', Number(process.env.TRUST_PROXY || 0));
app.use(helmet({contentSecurityPolicy:{directives:{
  frameSrc:["'self'","blob:"],imgSrc:["'self'","data:","blob:"],
}}}));
app.use((req,res,next)=>{
  const origin=req.get('origin');
  if(origin&&!allowedOrigins.has(origin))return res.status(403).json({error:'Origem não autorizada.'});
  if(origin){
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, X-File-Name');
    res.setHeader('Access-Control-Allow-Methods','GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Vary','Origin');
  }
  if(req.method==='OPTIONS')return res.sendStatus(204);
  next();
});
app.use(express.json({limit:'1mb'}));
const documentsDir = process.env.DOCUMENTS_DIR || '/data/documents';
const frontendDir = process.env.FRONTEND_DIR || '';
const apiLimiter=rateLimit({windowMs:15*60*1000,limit:600,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Muitas solicitações. Tente novamente em alguns minutos.'}});
const rsvpLimiter=rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Muitas tentativas. Aguarde alguns minutos e tente novamente.'}});
const messageLimiter=rateLimit({windowMs:15*60*1000,limit:10,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Muitos recados enviados. Tente novamente mais tarde.'}});
const loginLimiter=rateLimit({windowMs:15*60*1000,limit:10,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.'}});

async function requireAccess(req,res,next){
  const token=String(req.get('authorization')||'').match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return res.status(401).json({error:'Entre para acessar este espaço.'});
  try{
    const tokenHash=hashSessionToken(token);
    const {rows}=await db.query(`SELECT u.id,u.email,u.display_name AS name,m.role,m.organizer_type AS "organizerType",p.name AS "profileName",p.permissions,s.token_hash AS "tokenHash",
      s.tenant_id AS "tenantId",t.name AS "tenantName"
      FROM app_sessions s JOIN app_users u ON u.id=s.user_id
      JOIN tenant_members m ON m.user_id=u.id AND m.tenant_id=s.tenant_id AND m.active
      JOIN tenant_profiles p ON p.id=m.role AND p.tenant_id=m.tenant_id JOIN tenants t ON t.id=m.tenant_id
      WHERE s.token_hash=$1 AND s.expires_at>now() AND u.is_active=true`,[tokenHash]);
    if(!rows.length)return res.status(401).json({error:'Sua sessão expirou. Entre novamente.'});
    req.authUser={id:rows[0].id,email:rows[0].email,name:rows[0].name,role:rows[0].role,organizerType:rows[0].organizerType,profileName:rows[0].profileName,permissions:rows[0].permissions,tenantId:rows[0].tenantId,tenantName:rows[0].tenantName};
    req.authSessionHash=rows[0].tokenHash;
    const area={tasks:'tasks',guests:'guests',vendors:'finance',expenses:'finance',payments:'finance','payment-plans':'finance',tables:'tables','couple-seating':'tables',timeline:'timeline',decisions:'decisions',documents:'documents','wedding-site':'site'}[req.path.split('/')[1]];
    if(area&&!can(req.authUser,`${area}.${req.method==='GET'?'read':'write'}`))return res.status(403).json({error:'Seu perfil não tem permissão para esta operação.'});
    if(/^\/space\/?$/.test(req.path)&&!can(req.authUser,'settings.write'))return res.status(403).json({error:'Você não pode editar o espaço.'});
    if(/^\/settings\/?$/.test(req.path)&&req.method==='PATCH'){
      const body=req.body||{};
      if((body.budget!==undefined&&!can(req.authUser,'finance.write'))||
        ((body.weddingDate!==undefined||body.coupleName!==undefined)&&!can(req.authUser,'settings.write')))
        return res.status(403).json({error:'Seu perfil não pode alterar estas configurações.'});
    }
    if(/^\/tasks\/[^/]+\/provider\/?$/.test(req.path)&&!can(req.authUser,'finance.write'))return res.status(403).json({error:'Seu perfil não pode cadastrar fornecedores.'});
    withTenant(req.authUser.tenantId,()=>next());
  }catch{
    res.status(503).json({error:'Não foi possível validar sua sessão.'});
  }
}

function isLoopbackHost(hostname){
  return ['localhost','127.0.0.1','::1'].includes(String(hostname||'').replace(/^\[|\]$/g,'').toLowerCase());
}

async function createSession(user, requestedTenant){
  const {rows:spaces}=await db.query(`SELECT t.id,t.name,m.role,m.organizer_type AS "organizerType",p.name AS "profileName",p.permissions
    FROM tenant_members m JOIN tenants t ON t.id=m.tenant_id
    JOIN tenant_profiles p ON p.tenant_id=m.tenant_id AND p.id=m.role
    WHERE m.user_id=$1 AND m.active ORDER BY m.created_at,t.id`,[user.id]);
  const space=requestedTenant?spaces.find(s=>s.id===requestedTenant):spaces[0];
  if(!space)throw Object.assign(new Error('Nenhum espaço ativo disponível.'),{status:403});
  const token=randomBytes(32).toString('base64url');
  const days=Math.min(30,Math.max(1,Number(process.env.AUTH_SESSION_DAYS)||7));
  const expiresAt=new Date(Date.now()+days*24*60*60*1000);
  await db.query('DELETE FROM app_sessions WHERE expires_at<=now()');
  await db.query('INSERT INTO app_sessions (token_hash,user_id,tenant_id,expires_at) VALUES ($1,$2,$3,$4)',[hashSessionToken(token),user.id,space.id,expiresAt]);
  return {token,expiresAt:expiresAt.toISOString(),user:{id:user.id,email:user.email,name:user.name,role:space.role,organizerType:space.organizerType,profileName:space.profileName,permissions:space.permissions,tenantId:space.id,tenantName:space.name,spaces:spaces.map(({id,name})=>({id,name}))}};
}

function requireAdmin(req,res,next){
  if(!can(req.authUser,'access.manage'))return res.status(403).json({error:'Você não pode gerenciar organizadores.'});
  next();
}

app.use('/api',(req,res,next)=>{
  res.setHeader('Cache-Control','no-store');
  const publicHealth=req.method==='GET'&&req.path==='/health';
  const publicAuthStatus=req.method==='GET'&&req.path==='/auth/status';
  const publicLogin=req.method==='POST'&&req.path==='/auth/login';
  const publicAuthSetup=req.method==='POST'&&req.path==='/auth/setup';
  const publicSignup=req.method==='POST'&&['/auth/register','/auth/accept-invite'].includes(req.path);
  const publicRsvp=/^\/rsvp\/[^/]+\/?$/.test(req.path)&&['GET','PATCH'].includes(req.method);
  const publicMessages=/^\/wedding-sites\/[^/]+\/messages\/?$/.test(req.path)&&['GET','POST'].includes(req.method);
  const publicSite=publicMessages||(req.method==='GET'&&/^\/wedding-sites\/[^/]+(?:\/media\/[^/]+)?\/?$/.test(req.path))||
    (req.method==='POST'&&/^\/wedding-sites\/[^/]+\/resolve\/?$/.test(req.path));
  if(publicMessages&&req.method==='POST')return messageLimiter(req,res,next);
  if(publicSite&&req.method==='POST')return rsvpLimiter(req,res,next);
  if(publicHealth||publicAuthStatus||publicLogin||publicAuthSetup||publicSignup||publicRsvp||publicSite)return next();
  apiLimiter(req,res,()=>requireAccess(req,res,next));
});

const schema = `
CREATE TABLE IF NOT EXISTS settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  wedding_date date,
  budget numeric(12,2) NOT NULL DEFAULT 0,
  couple_name text NOT NULL DEFAULT 'Seu casamento',
  task_checklist_initialized boolean NOT NULL DEFAULT false,
  task_checklist_version integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tasks (
  id bigserial PRIMARY KEY, title text NOT NULL, category text NOT NULL DEFAULT 'Organização',
  due_date date, done boolean NOT NULL DEFAULT false,
  timeline_group text NOT NULL DEFAULT 'De 10 a 12 meses', is_essential boolean NOT NULL DEFAULT false,
  is_default boolean NOT NULL DEFAULT false, position integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tables_plan (
  id bigserial PRIMARY KEY, name text NOT NULL, seats integer NOT NULL DEFAULT 8 CHECK (seats > 0)
);
CREATE TABLE IF NOT EXISTS guests (
  id bigserial PRIMARY KEY, name text NOT NULL, group_name text NOT NULL DEFAULT 'Outros',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('confirmed','pending','declined')),
  diet text NOT NULL DEFAULT '—', table_id bigint REFERENCES tables_plan(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS expenses (
  id bigserial PRIMARY KEY, name text NOT NULL, category text NOT NULL DEFAULT 'Outros',
  amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  paid numeric(12,2) NOT NULL DEFAULT 0 CHECK (paid >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS vendors (
  id bigserial PRIMARY KEY, name text NOT NULL, category text NOT NULL DEFAULT 'Outros',
  contact text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'Em negociação',
  contract_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (contract_amount >= 0),
  paid_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wedding_timeline (
  id bigserial PRIMARY KEY, event_time time NOT NULL, title text NOT NULL,
  location text NOT NULL DEFAULT '', notes text NOT NULL DEFAULT '', assigned_to text NOT NULL DEFAULT '',
  vendor_id bigint REFERENCES vendors(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS payments (
  id bigserial PRIMARY KEY, vendor_id bigint REFERENCES vendors(id) ON DELETE CASCADE,
  expense_id bigint REFERENCES expenses(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL CHECK (amount > 0), due_date date NOT NULL,
  description text NOT NULL DEFAULT '', source text NOT NULL DEFAULT 'manual', paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((vendor_id IS NOT NULL AND expense_id IS NULL) OR (vendor_id IS NULL AND expense_id IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS documents (
  id bigserial PRIMARY KEY, title text NOT NULL, original_name text NOT NULL,
  mime_type text NOT NULL, file_size integer NOT NULL, storage_name text NOT NULL UNIQUE,
  storage_provider text NOT NULL DEFAULT 'local',
  vendor_id bigint REFERENCES vendors(id) ON DELETE SET NULL,
  task_id bigint REFERENCES tasks(id) ON DELETE SET NULL,
  expense_id bigint REFERENCES expenses(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS decisions (
  id bigserial PRIMARY KEY, title text NOT NULL, category text NOT NULL DEFAULT 'Geral',
  notes text NOT NULL DEFAULT '', due_date date,
  options jsonb NOT NULL DEFAULT '[]'::jsonb, chosen_option integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS app_profiles (
  id text PRIMARY KEY, name text NOT NULL UNIQUE, description text NOT NULL DEFAULT '',
  permissions text[] NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS app_migrations (id text PRIMARY KEY);
CREATE TABLE IF NOT EXISTS app_users (
  id bigserial PRIMARY KEY, email text NOT NULL UNIQUE, password_hash text NOT NULL,
  display_name text NOT NULL DEFAULT '', role text NOT NULL DEFAULT 'organizer',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS app_sessions (
  token_hash text PRIMARY KEY, user_id bigint NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
`;

async function initialize() {
  const pool=db;
  if(!['local','supabase'].includes(storageDriver))throw new Error('STORAGE_DRIVER deve ser local ou supabase.');
  if(storageDriver==='supabase'&&(!storageClient||!storageBucket))throw new Error('Configure SUPABASE_URL, SUPABASE_SECRET_KEY e SUPABASE_STORAGE_BUCKET para usar o armazenamento privado.');
  if(process.env.NODE_ENV==='production'){
    if(!process.env.DATABASE_URL)throw new Error('Produção exige DATABASE_URL.');
    if(storageDriver==='local'&&!path.isAbsolute(documentsDir))throw new Error('DOCUMENTS_DIR deve ser um caminho absoluto em produção.');
    if(!process.env.CORS_ORIGINS||[...allowedOrigins].some(origin=>!origin.startsWith('https://')))throw new Error('Produção exige CORS_ORIGINS com origens HTTPS explícitas.');
    if(storageDriver==='supabase'&&!supabaseUrl.startsWith('https://'))throw new Error('SUPABASE_URL deve usar HTTPS em produção.');
  }
  if(storageDriver==='local'){
    if(process.env.REQUIRE_DOCUMENTS_VOLUME==='true'){
      const mounts=await readFile('/proc/self/mountinfo','utf8');
      if(!mounts.split('\n').some(line=>line.split(' ')[4]==='/data'))throw new Error('Monte o volume persistente de documentos em /data.');
      if(!documentsDir.startsWith('/data/'))throw new Error('DOCUMENTS_DIR deve estar dentro de /data.');
    }
    await mkdir(documentsDir,{recursive:true});
    await access(documentsDir,fsConstants.R_OK|fsConstants.W_OK);
  }
  if(frontendDir)await access(path.join(frontendDir,'index.html'),fsConstants.R_OK);
  await pool.query(schema);
  await pool.query(`ALTER TABLE app_users ADD COLUMN IF NOT EXISTS display_name text NOT NULL DEFAULT '';
    ALTER TABLE app_users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'organizer';
    ALTER TABLE app_users ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
    ALTER TABLE app_users DROP CONSTRAINT IF EXISTS app_users_role_check`);
  const migration=await pool.connect();
  try{
    await migration.query('BEGIN');
    await migration.query("SELECT pg_advisory_xact_lock(hashtext('laco-profiles-migration'))");
    const seeded=await migration.query("SELECT 1 FROM app_migrations WHERE id='profiles-v1'");
    if(!seeded.rowCount){
      for(const profile of DEFAULT_PROFILES)await migration.query(
        'INSERT INTO app_profiles (id,name,description,permissions) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING',
        [profile.id,profile.name,profile.description,profile.permissions]);
      await migration.query("INSERT INTO app_migrations (id) VALUES ('profiles-v1')");
    }
    await migration.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='app_users_profile_fk' AND conrelid='app_users'::regclass) THEN
        ALTER TABLE app_users ADD CONSTRAINT app_users_profile_fk FOREIGN KEY (role) REFERENCES app_profiles(id) ON DELETE RESTRICT;
      END IF;
    END $$`);
    await migration.query('COMMIT');
  }catch(error){await migration.query('ROLLBACK');throw error}finally{migration.release()}
  await pool.query('ALTER TABLE app_users ENABLE ROW LEVEL SECURITY; ALTER TABLE app_sessions ENABLE ROW LEVEL SECURITY');
  let initialUser;
  const {rows:[userCount]}=await pool.query('SELECT count(*)::int AS count FROM app_users');
  if(userCount.count===0){
    const password=process.env.INITIAL_ADMIN_PASSWORD;
    const email=process.env.INITIAL_ADMIN_EMAIL||(password&&process.env.NODE_ENV!=='production'?defaultAdminEmail:'');
    if(password&&!email)throw new Error('Informe INITIAL_ADMIN_EMAIL ao configurar a conta inicial.');
    if(password){
      initialUser=await createUser(pool,email,password,{name:process.env.INITIAL_ADMIN_NAME||defaultAdminName,role:'admin'});
      console.log(`Conta inicial criada para ${normalizeEmail(email)}.`);
    }
  }
  await pool.query(`ALTER TABLE settings ALTER COLUMN wedding_date DROP NOT NULL;
    ALTER TABLE settings ALTER COLUMN wedding_date DROP DEFAULT;
    ALTER TABLE settings ALTER COLUMN budget SET DEFAULT 0;
    ALTER TABLE settings ALTER COLUMN couple_name SET DEFAULT 'Seu casamento';
    ALTER TABLE settings ADD COLUMN IF NOT EXISTS task_checklist_initialized boolean NOT NULL DEFAULT false;
    ALTER TABLE settings ADD COLUMN IF NOT EXISTS task_checklist_version integer NOT NULL DEFAULT 0;
    ALTER TABLE tasks ALTER COLUMN due_date DROP NOT NULL;
    ALTER TABLE tasks ALTER COLUMN due_date DROP DEFAULT;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS timeline_group text NOT NULL DEFAULT 'De 10 a 12 meses';
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS is_essential boolean NOT NULL DEFAULT false;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS is_default boolean NOT NULL DEFAULT false;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS position integer;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS provider_category text;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS vendor_id bigint REFERENCES vendors(id) ON DELETE SET NULL;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS assigned_to text NOT NULL DEFAULT '';
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS notes text NOT NULL DEFAULT '';
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS action_key text;
    ALTER TABLE guests ADD COLUMN IF NOT EXISTS phone text NOT NULL DEFAULT '';
    ALTER TABLE guests ADD COLUMN IF NOT EXISTS accessibility text NOT NULL DEFAULT '';
    ALTER TABLE guests ADD COLUMN IF NOT EXISTS plus_one_name text NOT NULL DEFAULT '';
    ALTER TABLE guests ADD COLUMN IF NOT EXISTS rsvp_deadline date;
    ALTER TABLE guests ADD COLUMN IF NOT EXISTS rsvp_token text;
    ALTER TABLE guests ALTER COLUMN rsvp_token DROP DEFAULT;
    ALTER TABLE vendors ADD COLUMN IF NOT EXISTS contract_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (contract_amount >= 0);
    ALTER TABLE vendors ADD COLUMN IF NOT EXISTS paid_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0);
    ALTER TABLE vendors ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'A combinar';
    ALTER TABLE vendors ADD COLUMN IF NOT EXISTS payment_notes text NOT NULL DEFAULT '';
    ALTER TABLE vendors ADD COLUMN IF NOT EXISTS pix_key text NOT NULL DEFAULT '';
    ALTER TABLE vendors ADD COLUMN IF NOT EXISTS installment_count integer NOT NULL DEFAULT 1;
    ALTER TABLE vendors ADD COLUMN IF NOT EXISTS first_payment_date date;
    ALTER TABLE payments ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';
    ALTER TABLE documents ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'local'`);
  await pool.query("ALTER TABLE documents ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Geral'");
  for(const table of ['settings','tasks','tables_plan','guests','expenses','vendors','wedding_timeline','payments','documents','decisions','app_users','app_sessions','app_profiles','app_migrations'])
    await pool.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
  await pool.query(`DO $$
    DECLARE restricted_role text;
    BEGIN
      FOREACH restricted_role IN ARRAY ARRAY['anon','authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=restricted_role) THEN
          EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I',restricted_role);
          EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I',restricted_role);
          EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I',restricted_role);
          EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I',restricted_role);
        END IF;
      END LOOP;
    END $$`);
  const { rows: guestsWithoutRsvpToken } = await pool.query('SELECT id FROM guests WHERE rsvp_token IS NULL');
  for (const guest of guestsWithoutRsvpToken) await pool.query('UPDATE guests SET rsvp_token=$1 WHERE id=$2',[randomBytes(24).toString('hex'),guest.id]);
  await pool.query('ALTER TABLE guests ALTER COLUMN rsvp_token SET NOT NULL; CREATE UNIQUE INDEX IF NOT EXISTS guests_rsvp_token_idx ON guests(rsvp_token)');
  await migrateTenancy(db);
  if(initialUser&&!(await db.query('SELECT 1 FROM tenant_members WHERE user_id=$1',[initialUser.id])).rowCount){
    const client=await db.connect();
    try{
      await client.query('BEGIN');
      await createTenant(client,'Casamento atual',initialUser.id);
      await client.query('COMMIT');
    }catch(error){await client.query('ROLLBACK');throw error}finally{client.release()}
  }
  const {rows:tenants}=await db.query('SELECT id FROM tenants');
  const scopedPool=tenantPool(db);
  for(const tenant of tenants)await withTenant(tenant.id,()=>ensureChecklist(scopedPool));
}



const resources = {
  tasks: { table: 'tasks', fields: { title: 'title', category: 'category', date: 'due_date', done: 'done', phase: 'timeline_group', essential: 'is_essential', providerCategory: 'provider_category', vendorId: 'vendor_id', assignedTo: 'assigned_to', notes: 'notes' }, columns: 'id,title,category,due_date AS date,done,timeline_group AS phase,is_essential AS essential,provider_category AS "providerCategory",vendor_id AS "vendorId",assigned_to AS "assignedTo",notes,action_key AS "actionKey"' },
  guests: { table: 'guests', columns: 'id,name,group_name AS "group",status,diet,table_id AS "tableId",phone,accessibility,guest_type AS "guestType",age,buffet_included AS "buffetIncluded",is_godparent AS "isGodparent",invitation_group AS "invitationGroup",rsvp_deadline::text AS "rsvpDeadline",rsvp_token AS "rsvpToken"' },
  expenses: { table: 'expenses', fields: { name: 'name', category: 'category', amount: 'amount', paid: 'paid' }, columns: 'id,name,category,amount,paid' },
  vendors: { table: 'vendors', fields: { name: 'name', category: 'category', contact: 'contact', status: 'status', contractAmount: 'contract_amount', paidAmount: 'paid_amount', paymentMethod: 'payment_method', paymentNotes: 'payment_notes', pixKey: 'pix_key', installmentCount: 'installment_count', firstPaymentDate: 'first_payment_date' }, columns: 'id,name,category,contact,status,contract_amount AS "contractAmount",paid_amount AS "paidAmount",payment_method AS "paymentMethod",payment_notes AS "paymentNotes",pix_key AS "pixKey",installment_count AS "installmentCount",first_payment_date::text AS "firstPaymentDate"' },
  tables: { table: 'tables_plan', fields: { name: 'name', seats: 'seats' }, columns: 'id,name,seats' },
  timeline: { table: 'wedding_timeline', fields: { time: 'event_time', title: 'title', location: 'location', notes: 'notes', assignedTo: 'assigned_to', vendorId: 'vendor_id' }, columns: 'id,to_char(event_time,\'HH24:MI\') AS time,title,location,notes,assigned_to AS "assignedTo",vendor_id AS "vendorId"' },
};

app.get('/api/health', async (_req,res) => {
  try { await db.query('SELECT 1'); res.json({ status: 'ok' }); }
  catch { res.status(503).json({ error: 'Banco de dados indisponível' }); }
});

app.get('/api/auth/status',async(_req,res,next)=>{
  try{
    const {rows:[row]}=await db.query('SELECT EXISTS(SELECT 1 FROM app_users) AS configured');
    res.json({configured:row.configured,canSetup:localFirstUserSetup&&isLoopbackHost(_req.hostname)&&!row.configured});
  }catch(error){next(error)}
});

app.post('/api/auth/setup',loginLimiter,async(req,res,next)=>{
  if(!localFirstUserSetup||!isLoopbackHost(req.hostname))return res.status(404).json({error:'Configuração inicial indisponível.'});
  const email=normalizeEmail(req.body?.email);
  const password=typeof req.body?.password==='string'?req.body.password:'';
  const name=String(req.body?.name||'').trim();
  try{validateAccount(email,password)}catch(error){return res.status(400).json({error:error.message})}
  if(name.length>100)return res.status(400).json({error:'O nome deve ter até 100 caracteres.'});
  const client=await db.connect();
  try{
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('laco-initial-user'))");
    const {rows:[row]}=await client.query('SELECT EXISTS(SELECT 1 FROM app_users) AS configured');
    if(row.configured){await client.query('ROLLBACK');return res.status(409).json({error:'A conta inicial já foi criada.'})}
    const user=await createUser(client,email,password,{name,role:'admin'});
    const tenantId=await createTenant(client,'Casamento atual',user.id);
    await client.query('COMMIT');
    res.status(201).json(await createSession(user,tenantId));
  }catch(error){
    await client.query('ROLLBACK').catch(()=>{});
    next(error);
  }finally{client.release()}
});

app.post('/api/auth/login',loginLimiter,async(req,res,next)=>{
  const email=normalizeEmail(req.body?.email);
  const password=typeof req.body?.password==='string'?req.body.password:'';
  try{
    const {rows:[user]}=await db.query('SELECT id,email,password_hash,display_name AS name,role,is_active FROM app_users WHERE email=$1',[email]);
    const valid=await verifyPassword(password.slice(0,128),user?.password_hash||DUMMY_PASSWORD_HASH);
    if(!user||!user.is_active||password.length<12||password.length>128||!valid)return res.status(401).json({error:'E-mail ou senha incorretos.'});
    res.json(await createSession(user,req.body?.tenantId));
  }catch(error){next(error)}
});

app.post('/api/auth/register',loginLimiter,async(req,res,next)=>{
  const email=normalizeEmail(req.body?.email),password=req.body?.password;
  const name=String(req.body?.name||'').trim(),spaceName=String(req.body?.spaceName||'').trim();
  try{validateAccount(email,password)}catch(error){return res.status(400).json({error:error.message})}
  if(!name||name.length>100||!spaceName||spaceName.length>120)return res.status(400).json({error:'Informe seu nome e o nome do casamento.'});
  const client=await db.connect();
  let user,tenantId;
  try{
    await client.query('BEGIN');
    user=await createUser(client,email,password,{name,role:'admin'});
    tenantId=await createTenant(client,spaceName,user.id);
    await client.query('COMMIT');
  }catch(error){
    await client.query('ROLLBACK').catch(()=>{});
    if(error.message.includes('Já existe'))return res.status(409).json({error:'Já existe uma conta com esse e-mail.'});
    return next(error);
  }finally{client.release()}
  try{
    res.status(201).json(await createSession(user,tenantId));
  }catch(error){next(error)}
});

app.post('/api/auth/accept-invite',loginLimiter,async(req,res,next)=>{
  const token=String(req.body?.token||''),password=req.body?.password;
  const name=String(req.body?.name||'').trim();
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)||typeof password!=='string'||password.length<12||password.length>128||name.length>100)
    return res.status(400).json({error:'Convite ou senha inválidos.'});
  const client=await db.connect();
  let user,tenantId;
  try{
    await client.query('BEGIN');
    const {rows:[invite]}=await client.query('SELECT * FROM tenant_invites WHERE token_hash=$1 AND expires_at>now() FOR UPDATE',[hashSessionToken(token)]);
    if(!invite){await client.query('ROLLBACK');return res.status(404).json({error:'Convite expirado ou inválido.'})}
    const {rows:[existing]}=await client.query('SELECT id,email,display_name AS name,password_hash,is_active FROM app_users WHERE email=$1',[invite.email]);
    if(existing){
      if(!existing.is_active||!await verifyPassword(password,existing.password_hash)){await client.query('ROLLBACK');return res.status(401).json({error:'Use a senha da conta existente para aceitar o convite.'})}
      user=existing;
    }else{
      if(!name){await client.query('ROLLBACK');return res.status(400).json({error:'Informe seu nome para criar a conta.'})}
      user=await createUser(client,invite.email,password,{name,role:'organizer'});
    }
    tenantId=invite.tenant_id;
    const added=await client.query(`INSERT INTO tenant_members (tenant_id,user_id,role,organizer_type) VALUES ($1,$2,$3,$4)
      ON CONFLICT (tenant_id,user_id) DO NOTHING RETURNING user_id`,[tenantId,user.id,invite.role,invite.organizer_type]);
    if(!added.rowCount){await client.query('ROLLBACK');return res.status(409).json({error:'Esta conta já pertence ao espaço.'})}
    await client.query('DELETE FROM tenant_invites WHERE id=$1',[invite.id]);
    await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK').catch(()=>{});return next(error)}
  finally{client.release()}
  try{res.status(201).json(await createSession(user,tenantId))}catch(error){next(error)}
});

app.get('/api/auth/session',async(req,res,next)=>{
  try{
    const {rows:spaces}=await db.query(`SELECT t.id,t.name FROM tenant_members m JOIN tenants t ON t.id=m.tenant_id
      WHERE m.user_id=$1 AND m.active ORDER BY m.created_at,t.id`,[req.authUser.id]);
    res.json({...req.authUser,spaces});
  }catch(error){next(error)}
});
app.post('/api/auth/switch',async(req,res,next)=>{
  try{
    const target=String(req.body?.tenantId||'');
    const {rows:[member]}=await db.query('SELECT 1 FROM tenant_members WHERE user_id=$1 AND tenant_id::text=$2 AND active',[req.authUser.id,target]);
    if(!member)return res.status(403).json({error:'Você não tem acesso a este espaço.'});
    const session=await createSession(req.authUser,target);
    await db.query('DELETE FROM app_sessions WHERE token_hash=$1',[req.authSessionHash]);
    res.json(session);
  }catch(error){next(error)}
});
app.post('/api/auth/logout',async(req,res,next)=>{
  try{await db.query('DELETE FROM app_sessions WHERE token_hash=$1',[req.authSessionHash]);res.status(204).end()}
  catch(error){next(error)}
});

app.post('/api/auth/password',loginLimiter,async(req,res,next)=>{
  const {currentPassword,password}=req.body||{};
  if(typeof currentPassword!=='string'||currentPassword.length>128||typeof password!=='string'||password.length<12||password.length>128)
    return res.status(400).json({error:'Informe a senha atual e uma nova senha de 12 a 128 caracteres.'});
  try{
    const {rows:[user]}=await db.query('SELECT password_hash FROM app_users WHERE id=$1',[req.authUser.id]);
    if(!user||!await verifyPassword(currentPassword,user.password_hash))return res.status(400).json({error:'Senha atual incorreta.'});
    const hash=await hashPassword(password),client=await db.connect();
    try{
      await client.query('BEGIN');
      await client.query('UPDATE app_users SET password_hash=$1 WHERE id=$2',[hash,req.authUser.id]);
      await client.query('DELETE FROM app_sessions WHERE user_id=$1 AND token_hash<>$2',[req.authUser.id,req.authSessionHash]);
      await client.query('COMMIT');
    }catch(error){await client.query('ROLLBACK');throw error}finally{client.release()}
    res.status(204).end();
  }catch(error){next(error)}
});

app.use('/api',createAccessRouter(pool,requireAdmin));
app.use('/api',createWeddingSiteRouter(db));

app.get('/api/bootstrap', async (_req,res,next) => {
  try {
    const [settings,tasks,guests,expenses,vendors,tables,timeline,payments,documents,decisions] = await Promise.all([
      pool.query(`SELECT wedding_date::text AS "weddingDate",budget,couple_name AS "coupleName",
        first_partner_name AS "firstName",second_partner_name AS "secondName",
        first_partner_table_id AS "firstTableId",second_partner_table_id AS "secondTableId"
        FROM settings WHERE id=1`),
      pool.query(`SELECT ${resources.tasks.columns} FROM tasks ORDER BY position NULLS LAST,due_date,id`),
      pool.query(`SELECT ${resources.guests.columns} FROM guests ORDER BY name`),
      pool.query(`SELECT ${resources.expenses.columns} FROM expenses ORDER BY id DESC`),
      pool.query(`SELECT ${resources.vendors.columns},(SELECT count(*)::int FROM tasks t WHERE t.vendor_id=vendors.id) AS "linkedTasks" FROM vendors ORDER BY id DESC`),
      pool.query(`SELECT ${resources.tables.columns} FROM tables_plan ORDER BY id`),
      pool.query(`SELECT t.id,to_char(t.event_time,'HH24:MI') AS time,t.title,t.location,t.notes,t.assigned_to AS "assignedTo",t.vendor_id AS "vendorId",v.name AS "vendorName" FROM wedding_timeline t LEFT JOIN vendors v ON v.id=t.vendor_id ORDER BY t.event_time,t.id`),
      pool.query(`SELECT p.id,p.vendor_id AS "vendorId",p.expense_id AS "expenseId",p.amount,p.due_date::text AS "dueDate",p.description,p.source,p.paid_at AS "paidAt",COALESCE(v.name,e.name) AS "targetName",CASE WHEN p.vendor_id IS NOT NULL THEN 'vendor' ELSE 'expense' END AS "targetType" FROM payments p LEFT JOIN vendors v ON v.id=p.vendor_id LEFT JOIN expenses e ON e.id=p.expense_id ORDER BY p.paid_at NULLS FIRST,p.due_date,p.id`),
      pool.query(`SELECT id,title,category,original_name AS "originalName",mime_type AS "mimeType",file_size AS "fileSize",vendor_id AS "vendorId",task_id AS "taskId",expense_id AS "expenseId",created_at AS "createdAt" FROM documents ORDER BY created_at DESC`),
      pool.query(`SELECT id,title,category,notes,due_date::text AS "dueDate",options,chosen_option AS "chosenOption",created_at AS "createdAt" FROM decisions ORDER BY chosen_option NULLS FIRST,due_date NULLS LAST,id DESC`),
    ]);
    const allowed=area=>can(_req.authUser,area+'.read');
    const site=await db.query('SELECT slug FROM public.wedding_sites WHERE tenant_id=$1 AND published IS NOT NULL',[_req.authUser.tenantId]);
    res.json({
      publicSiteSlug:allowed('guests')||allowed('site')?site.rows[0]?.slug||null:null,
      settings:{...(allowed('settings')?{weddingDate:settings.rows[0]?.weddingDate,coupleName:settings.rows[0]?.coupleName}:{}),
        ...(allowed('finance')?{budget:settings.rows[0]?.budget}:{})},
      couple:allowed('tables')||allowed('settings')?{
        firstName:settings.rows[0]?.firstName||'',secondName:settings.rows[0]?.secondName||'',
        ...(allowed('tables')?{firstTableId:settings.rows[0]?.firstTableId,secondTableId:settings.rows[0]?.secondTableId}:{})
      }:{},
      tasks:allowed('tasks')?tasks.rows:[], guests:allowed('guests')?guests.rows:[],
      expenses:allowed('finance')?expenses.rows:[], vendors:allowed('finance')?vendors.rows:[],
      tables:allowed('tables')?tables.rows:[],
      timeline:allowed('timeline')?timeline.rows.map(row=>allowed('finance')?row:{...row,vendorName:null,vendorId:null}):[],
      payments:allowed('finance')?payments.rows:[], documents:allowed('documents')?documents.rows:[],
      decisions:allowed('decisions')?decisions.rows:[],
    });
  } catch (error) { next(error); }
});

app.patch('/api/space',async(req,res,next)=>{
  const spaceName=String(req.body?.spaceName||'').trim();
  const firstName=String(req.body?.firstName||'').trim(),secondName=String(req.body?.secondName||'').trim();
  if(!spaceName||spaceName.length>120||firstName.length>100||secondName.length>100)
    return res.status(400).json({error:'Informe o nome do espaço (até 120 caracteres) e nomes de até 100 caracteres.'});
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    await client.query('UPDATE public.tenants SET name=$1 WHERE id=$2',[spaceName,req.authUser.tenantId]);
    await client.query(`UPDATE settings SET first_partner_name=$1,second_partner_name=$2,
      first_partner_table_id=CASE WHEN $1='' THEN NULL ELSE first_partner_table_id END,
      second_partner_table_id=CASE WHEN $2='' THEN NULL ELSE second_partner_table_id END,
      couple_name=CASE WHEN $3<>'' THEN $3
        WHEN first_partner_name<>'' OR second_partner_name<>'' THEN $4 ELSE couple_name END WHERE id=1`,
    [firstName,secondName,[firstName,secondName].filter(Boolean).join(' e '),spaceName]);
    await client.query('COMMIT');
    res.json({spaceName,firstName,secondName});
  }catch(error){await client.query('ROLLBACK').catch(()=>{});next(error)}
  finally{client.release()}
});

app.patch('/api/couple-seating/:slot',async(req,res,next)=>{
  const id=req.body?.tableId;
  if(!['first','second','group'].includes(req.params.slot)||!(id===null||(typeof id==='number'&&Number.isSafeInteger(id)&&id>0)))
    return res.status(400).json({error:'Assento inválido.'});
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    await seatCouple(client,id);
    await client.query('COMMIT');
    res.status(204).end();
  }catch(error){
    await client.query('ROLLBACK').catch(()=>{});
    if(error.httpStatus)return res.status(error.httpStatus).json({error:error.message});
    next(error);
  }finally{client.release()}
});

app.patch('/api/settings', async (req,res,next) => {
  try {
    const fields = { weddingDate:'wedding_date', budget:'budget', coupleName:'couple_name' };
    const sets=[], values=[];
    for (const [key,column] of Object.entries(fields)) if (req.body[key] !== undefined) { values.push(req.body[key]); sets.push(`${column}=$${values.length}`); }
    if (!sets.length) return res.status(400).json({ error:'Nenhuma configuração enviada' });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`UPDATE settings SET ${sets.join(',')} WHERE id=1 RETURNING wedding_date::text AS "weddingDate",budget,couple_name AS "coupleName"`,values);
      if (req.body.weddingDate !== undefined) {
        const { rows } = await client.query('SELECT id,timeline_group FROM tasks WHERE is_default=true');
        for (const task of rows) {
          const phase = DEFAULT_WEDDING_TASKS.find(item => item.timelineGroup === task.timeline_group)?.phase;
          await client.query('UPDATE tasks SET due_date=$1 WHERE id=$2',[checklistDueDate(req.body.weddingDate,phase),task.id]);
        }
      }
      await client.query('COMMIT');
      res.json(result.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  } catch (error) { next(error); }
});

function monthlyDueDate(value,offset){
  const [year,month,day]=String(value).slice(0,10).split('-').map(Number);
  const monthIndex=month-1+offset,targetYear=year+Math.floor(monthIndex/12),targetMonth=((monthIndex%12)+12)%12;
  const lastDay=new Date(Date.UTC(targetYear,targetMonth+1,0)).getUTCDate();
  return `${targetYear}-${String(targetMonth+1).padStart(2,'0')}-${String(Math.min(day,lastDay)).padStart(2,'0')}`;
}
function splitInstallments(value,count){
  const cents=Math.round(Number(value)*100),base=Math.floor(cents/count),extra=cents%count;
  return Array.from({length:count},(_,index)=>(base+(index<extra?1:0))/100);
}
const validPixKey=value=>value===undefined||(typeof value==='string'&&value.trim().length<=200&&!/[\u0000-\u001f\u007f]/.test(value));
async function replaceVendorPlan(client,vendor){
  const custom=await client.query("SELECT 1 FROM payments WHERE vendor_id=$1 AND source IN ('custom-plan','entry-plan') LIMIT 1",[vendor.id]);
  if(custom.rowCount){
    const {rows:[sum]}=await client.query('SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE vendor_id=$1 AND paid_at IS NULL',[vendor.id]);
    if(Math.round(Number(sum.total)*100)>Math.round((Number(vendor.contractAmount)-Number(vendor.paidAmount))*100))throw Object.assign(new Error('O saldo não cobre as parcelas personalizadas. Ajuste o plano primeiro.'),{status:400});
    return;
  }
  await client.query(`DELETE FROM payments WHERE vendor_id=$1 AND source='vendor-plan' AND paid_at IS NULL`,[vendor.id]);
  if(!vendor.firstPaymentDate)return;
  const installmentCount=Number(vendor.installmentCount||1);
  if(!Number.isInteger(installmentCount)||installmentCount<1||installmentCount>60)throw Object.assign(new Error('Escolha de 1 a 60 parcelas.'),{status:400});
  const remaining=Math.max(0,Number(vendor.contractAmount||0)-Number(vendor.paidAmount||0));
  if(remaining<=0)return;
  const {rows:[scheduled]}=await client.query(`SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE vendor_id=$1 AND paid_at IS NULL`,[vendor.id]);
  const available=Math.max(0,remaining-Number(scheduled.total||0));
  if(available<=0)return;
  const totalCents=Math.round(available*100);
  if(installmentCount>totalCents)throw Object.assign(new Error('O número de parcelas é maior que o saldo disponível em centavos.'),{status:400});
  const amounts=splitInstallments(available,installmentCount);
  for(let index=0;index<installmentCount;index++){
    await client.query(`INSERT INTO payments (vendor_id,amount,due_date,description,source) VALUES ($1,$2,$3,$4,'vendor-plan')`,[vendor.id,amounts[index],monthlyDueDate(vendor.firstPaymentDate,index),`Parcela ${index+1}/${installmentCount}`]);
  }
}

app.post('/api/vendors',async(req,res,next)=>{
  const body=req.body;
  const contractAmount=Number(body.contractAmount||0),paidAmount=Number(body.paidAmount||0),installmentCount=Number(body.installmentCount||1);
  if(!body.name||!body.category)return res.status(400).json({error:'Informe o nome e a categoria do fornecedor.'});
  if(!validPixKey(body.pixKey))return res.status(400).json({error:'Informe uma chave Pix válida de até 200 caracteres.'});
  if(!Number.isFinite(contractAmount)||!Number.isFinite(paidAmount)||contractAmount<0||paidAmount<0||paidAmount>contractAmount)return res.status(400).json({error:'Revise os valores do contrato e do que já foi pago.'});
  if(!Number.isInteger(installmentCount)||installmentCount<1||installmentCount>60)return res.status(400).json({error:'Escolha de 1 a 60 parcelas.'});
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const {rows:[vendor]}=await client.query(`INSERT INTO vendors (name,category,contact,status,contract_amount,paid_amount,payment_method,payment_notes,installment_count,first_payment_date,pix_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING ${resources.vendors.columns}`,[String(body.name).trim(),body.category,body.contact||'',body.status||'Em negociação',contractAmount,paidAmount,body.paymentMethod||'A combinar',body.paymentNotes||'',installmentCount,body.firstPaymentDate||null,(body.pixKey||'').trim()]);
    await replaceVendorPlan(client,vendor);await client.query('COMMIT');res.status(201).json(vendor);
  }catch(error){await client.query('ROLLBACK');if(error.status)return res.status(error.status).json({error:error.message});next(error)}finally{client.release()}
});
app.patch('/api/vendors/:id',async(req,res,next)=>{
  if(!validPixKey(req.body?.pixKey))return res.status(400).json({error:'Informe uma chave Pix válida de até 200 caracteres.'});
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const currentResult=await client.query('SELECT * FROM vendors WHERE id=$1 FOR UPDATE',[req.params.id]);
    if(!currentResult.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'Fornecedor não encontrado.'})}
    const current=currentResult.rows[0],entries=Object.entries(resources.vendors.fields).filter(([key])=>req.body[key]!==undefined);
    if(!entries.length){await client.query('ROLLBACK');return res.status(400).json({error:'Nenhuma alteração enviada.'})}
    const next={...current};
    for(const [key,column] of entries)next[column]=req.body[key];
    next.contract_amount=Number(next.contract_amount||0);next.paid_amount=Number(next.paid_amount||0);next.installment_count=Number(next.installment_count||1);
    if(next.paid_amount>next.contract_amount||next.contract_amount<0||next.paid_amount<0){await client.query('ROLLBACK');return res.status(400).json({error:'Revise os valores do contrato e do que já foi pago.'})}
    if(!Number.isInteger(next.installment_count)||next.installment_count<1||next.installment_count>60){await client.query('ROLLBACK');return res.status(400).json({error:'Escolha de 1 a 60 parcelas.'})}
    const values=entries.map(([key,column])=>['contract_amount','paid_amount','installment_count'].includes(column)?Number(req.body[key]||0):column==='pix_key'?req.body[key].trim():req.body[key]);
    const sets=entries.map(([,column],index)=>`${column}=$${index+1}`);values.push(req.params.id);
    const {rows:[vendor]}=await client.query(`UPDATE vendors SET ${sets.join(',')} WHERE id=$${values.length} RETURNING ${resources.vendors.columns}`,values);
    const currentDate=current.first_payment_date?String(current.first_payment_date).slice(0,10):null,nextDate=next.first_payment_date?String(next.first_payment_date).slice(0,10):null;
    const planChanged=Number(current.installment_count)!==next.installment_count||currentDate!==nextDate||Number(current.contract_amount)!==next.contract_amount||Number(current.paid_amount)!==next.paid_amount;
    if(planChanged)await replaceVendorPlan(client,vendor);
    await client.query('COMMIT');res.json(vendor);
  }catch(error){await client.query('ROLLBACK');if(error.status)return res.status(error.status).json({error:error.message});next(error)}finally{client.release()}
});

app.post('/api/tasks/:id/provider', async (req,res,next) => {
  const { name,category,contact='',status='Em negociação',contractAmount=0,paidAmount=0,paymentMethod='A combinar',paymentNotes='',pixKey='',installmentCount=1,firstPaymentDate=null } = req.body;
  if (!name || !category) return res.status(400).json({ error:'Informe o nome e a categoria do fornecedor.' });
  if(!validPixKey(pixKey))return res.status(400).json({error:'Informe uma chave Pix válida de até 200 caracteres.'});
  if (Number(paidAmount) > Number(contractAmount)) return res.status(400).json({ error:'O valor já pago não pode superar o valor do contrato.' });
  if (!Number.isInteger(Number(installmentCount))||Number(installmentCount)<1||Number(installmentCount)>60) return res.status(400).json({error:'Escolha de 1 a 60 parcelas.'});
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const task = await client.query('SELECT id FROM tasks WHERE id=$1',[req.params.id]);
    if (!task.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error:'Tarefa não encontrada.' });
    }
    const vendor = await client.query(`INSERT INTO vendors (name,category,contact,status,contract_amount,paid_amount,payment_method,payment_notes,installment_count,first_payment_date,pix_key)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING ${resources.vendors.columns}`,
    [name,category,contact,status,Number(contractAmount),Number(paidAmount),paymentMethod,paymentNotes,Number(installmentCount),firstPaymentDate,pixKey.trim()]);
    await replaceVendorPlan(client,vendor.rows[0]);
    await client.query('UPDATE tasks SET vendor_id=$1 WHERE id=$2',[vendor.rows[0].id,req.params.id]);
    await client.query('COMMIT');
    res.status(201).json(vendor.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally { client.release(); }
});

async function withRsvpTenant(req,res,next){
  try{
    const {rows:[guest]}=await db.query('SELECT tenant_id FROM guests WHERE rsvp_token=$1',[req.params.token]);
    if(!guest)return res.status(404).json({error:'Este convite não foi encontrado.'});
    withTenant(guest.tenant_id,()=>next());
  }catch(error){next(error)}
}
app.get('/api/rsvp/:token',rsvpLimiter,withRsvpTenant,async(req,res,next)=>{
  try{
    const {rows}=await pool.query(`SELECT g.name,g.status,g.invitation_group,g.diet,g.accessibility,
      g.rsvp_deadline::text AS "rsvpDeadline",s.couple_name AS "coupleName",
      s.first_partner_name AS "firstPartnerName",s.second_partner_name AS "secondPartnerName",
      t.name AS "spaceName",s.wedding_date::text AS "weddingDate"
      FROM guests g CROSS JOIN settings s JOIN public.tenants t ON t.id=s.tenant_id
      WHERE g.rsvp_token=$1 AND s.id=1`,[req.params.token]);
    if(!rows.length)return res.status(404).json({error:'Este convite não foi encontrado.'});
    const {invitation_group,...invitation}=rows[0];
    const people=await pool.query('SELECT id,name,diet,accessibility,guest_type AS "guestType",age FROM guests WHERE invitation_group=$1 ORDER BY name,id',[invitation_group]);
    res.json({...invitation,people:people.rows});
  }catch(error){next(error)}
});
app.patch('/api/rsvp/:token',rsvpLimiter,withRsvpTenant,async(req,res,next)=>{
  const {status,diet='',accessibility='',plusOneName='',people}=req.body||{};
  if(!['confirmed','declined'].includes(status))return res.status(400).json({error:'Escolha se poderá comparecer.'});
  if(typeof diet!=='string'||typeof accessibility!=='string'||diet.length>500||accessibility.length>2000)
    return res.status(400).json({error:'Revise as observações do convite.'});
  try{
    const guest=await saveRsvp(pool,req.params.token,{status,diet,accessibility,plusOneName,people});
    if(!guest)return res.status(404).json({error:'Este convite não foi encontrado.'});
    res.json(guest);
  }catch(error){if(error.httpStatus)return res.status(error.httpStatus).json({error:error.message});next(error)}
});

app.patch('/api/payment-plans/:type/:id',async(req,res,next)=>{
  const {type,id}=req.params, items=req.body?.installments;
  const config={vendor:['vendors','vendor_id','contract_amount','paid_amount'],expense:['expenses','expense_id','amount','paid']}[type];
  const invalid=message=>res.status(400).json({error:message});
  if(!config||!/^\d+$/.test(id)||!Array.isArray(items)||items.length>60)return invalid('Plano de parcelas inválido.');
  const normalized=[];
  for(const item of items){
    const amount=Number(item?.amount),date=String(item?.dueDate||'');
    if(!Number.isFinite(amount)||amount<=0||amount>9999999999.99||Math.abs(amount*100-Math.round(amount*100))>0.00001||
      !/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+'T00:00:00Z'))||
      new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)return invalid('Informe valores positivos com até duas casas e vencimentos válidos.');
    const entry=item.kind==='entry';
    normalized.push({id:item.id==null?null:String(item.id),amount:Math.round(amount*100)/100,date,entry,paid:entry&&item.paid===true,description:entry?'Entrada':String(item.description||'').trim().slice(0,180)});
  }
  const ids=normalized.filter(p=>p.id!==null).map(p=>p.id);
  if(new Set(ids).size!==ids.length)return invalid('Há parcelas duplicadas.');
  if(normalized.some(p=>p.paid)&&!req.body?.financials)return invalid('Informe os dados financeiros ao registrar a entrada paga.');
  if(!validPixKey(req.body?.financials?.pixKey))return invalid('Informe uma chave Pix válida de até 200 caracteres.');
  const [table,owner,totalColumn,paidColumn]=config,client=await pool.connect();
  try{
    await client.query('BEGIN');
    const existing=await client.query(`SELECT id,paid_at,amount,source FROM payments WHERE ${owner}=$1 FOR UPDATE`,[id]);
    const target=await client.query(`SELECT ${totalColumn} AS total,${paidColumn} AS paid FROM ${table} WHERE id=$1 FOR UPDATE`,[id]);
    if(!target.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'Contrato ou despesa não encontrado.'})}
    const latest=await client.query(`SELECT id FROM payments WHERE ${owner}=$1`,[id]);
    if(latest.rowCount!==existing.rowCount||latest.rows.some(p=>!existing.rows.some(old=>old.id===p.id))){
      await client.query('ROLLBACK');return res.status(409).json({error:'O plano foi alterado. Atualize a página e tente novamente.'});
    }
    const pending=new Set(existing.rows.filter(p=>!p.paid_at).map(p=>String(p.id)));
    if(ids.some(id=>!pending.has(id))){await client.query('ROLLBACK');return res.status(409).json({error:'Uma parcela foi alterada ou já foi paga. Atualize a página.'})}
    if(normalized.filter(p=>p.entry).length+existing.rows.filter(p=>p.paid_at&&p.source==='entry-plan').length>1){
      await client.query('ROLLBACK');return invalid('O plano pode ter apenas uma entrada.');
    }
    let totalCents=Math.round(Number(target.rows[0].total)*100),paidCents=Math.round(Number(target.rows[0].paid)*100);
    const financials=req.body?.financials;
    if(financials){
      const asCents=value=>{const n=Number(value);return Number.isFinite(n)&&n>=0&&n<=9999999999.99&&Math.abs(n*100-Math.round(n*100))<0.00001?Math.round(n*100):null};
      const contract=asCents(financials.total),opening=asCents(financials.openingPaid);
      const recorded=existing.rows.filter(p=>p.paid_at).reduce((n,p)=>n+Math.round(Number(p.amount)*100),0);
      if(contract===null||opening===null||opening+recorded>contract){
        await client.query('ROLLBACK');return invalid('Revise o valor do contrato e os pagamentos anteriores.');
      }
      totalCents=contract;paidCents=opening+recorded;
    }
    paidCents+=normalized.filter(p=>p.paid).reduce((n,p)=>n+Math.round(p.amount*100),0);
    const available=totalCents-paidCents;
    const sum=normalized.filter(p=>!p.paid).reduce((n,p)=>n+Math.round(p.amount*100),0);
    if(sum>available){await client.query('ROLLBACK');return invalid('A soma das parcelas supera o saldo a pagar.')}
    for(const old of pending)if(!ids.includes(old))await client.query('DELETE FROM payments WHERE id=$1',[old]);
    for(let i=0;i<normalized.length;i++){
      const p=normalized[i],description=p.description||`Parcela ${i+1}/${normalized.length}`;
      const source=p.entry?'entry-plan':'custom-plan';
      if(p.id)await client.query("UPDATE payments SET amount=$1,due_date=$2,description=$3,source=$4,paid_at=CASE WHEN $5 THEN $2::date::timestamptz ELSE NULL END WHERE id=$6",[p.amount,p.date,description,source,p.paid,p.id]);
      else await client.query(`INSERT INTO payments (${owner},amount,due_date,description,source,paid_at) VALUES ($1,$2,$3,$4,$5,CASE WHEN $6 THEN $3::date::timestamptz ELSE NULL END)`,[id,p.amount,p.date,description,source,p.paid]);
    }
    if(financials&&type==='vendor')await client.query(
      'UPDATE vendors SET contract_amount=$1,paid_amount=$2,payment_method=$3,payment_notes=$4,pix_key=COALESCE($5,pix_key) WHERE id=$6',
      [totalCents/100,paidCents/100,String(financials.method||'A combinar').slice(0,80),String(financials.notes||'').slice(0,1000),financials.pixKey===undefined?null:financials.pixKey.trim(),id]);
    if(financials&&type==='expense')await client.query('UPDATE expenses SET amount=$1,paid=$2 WHERE id=$3',[totalCents/100,paidCents/100,id]);
    await client.query('COMMIT');res.json({ok:true});
  }catch(error){await client.query('ROLLBACK');next(error)}finally{client.release()}
});

app.post('/api/payments',async(req,res,next)=>{
  const {vendorId,expenseId,amount,dueDate,description=''}=req.body;
  if((Boolean(vendorId)===Boolean(expenseId))||!Number.isFinite(Number(amount))||Number(amount)<=0||!dueDate)return res.status(400).json({error:'Informe fornecedor ou despesa, valor e vencimento.'});
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const targetType=vendorId?'vendor':'expense',targetId=Number(vendorId||expenseId),table=vendorId?'vendors':'expenses',amountColumn=vendorId?'contract_amount':'amount',paidColumn=vendorId?'paid_amount':'paid';
    const target=await client.query(`SELECT id,${amountColumn} AS amount,${paidColumn} AS paid FROM ${table} WHERE id=$1 FOR UPDATE`,[targetId]);
    if(!target.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'Fornecedor ou despesa não encontrado.'})}
    const ownerColumn=vendorId?'vendor_id':'expense_id';
    const {rows:[scheduled]}=await client.query(`SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE ${ownerColumn}=$1 AND paid_at IS NULL`,[targetId]);
    const remaining=Number(target.rows[0].amount)-Number(target.rows[0].paid)-Number(scheduled.total||0);
    if(Number(amount)>remaining){await client.query('ROLLBACK');return res.status(400).json({error:'A parcela supera o saldo que falta pagar.'})}
    const inserted=await client.query(`INSERT INTO payments (${targetType==='vendor'?'vendor_id':'expense_id'},amount,due_date,description) VALUES ($1,$2,$3,$4) RETURNING id,vendor_id AS "vendorId",expense_id AS "expenseId",amount,due_date::text AS "dueDate",description,paid_at AS "paidAt"`,[targetId,Number(amount),dueDate,String(description).trim()]);
    await client.query('COMMIT');res.status(201).json(inserted.rows[0]);
  }catch(error){await client.query('ROLLBACK');next(error)}finally{client.release()}
});
app.patch('/api/payments/:id',async(req,res,next)=>{
  if(req.body.paid!==true)return res.status(400).json({error:'O pagamento só pode ser marcado como realizado.'});
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const payment=await client.query('SELECT * FROM payments WHERE id=$1 FOR UPDATE',[req.params.id]);
    if(!payment.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'Pagamento não encontrado.'})}
    const row=payment.rows[0];
    if(row.paid_at){await client.query('ROLLBACK');return res.status(409).json({error:'Este pagamento já foi registrado.'})}
    const table=row.vendor_id?'vendors':'expenses',paidColumn=row.vendor_id?'paid_amount':'paid',totalColumn=row.vendor_id?'contract_amount':'amount',targetId=row.vendor_id||row.expense_id;
    const target=await client.query(`SELECT ${totalColumn} AS total,${paidColumn} AS paid FROM ${table} WHERE id=$1 FOR UPDATE`,[targetId]);
    if(!target.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'Contrato ou despesa não encontrado.'})}
    if(Number(target.rows[0].paid)+Number(row.amount)>Number(target.rows[0].total)){await client.query('ROLLBACK');return res.status(409).json({error:'O contrato foi alterado e a parcela agora supera o saldo.'})}
    await client.query(`UPDATE ${table} SET ${paidColumn}=${paidColumn}+$1 WHERE id=$2`,[row.amount,targetId]);
    const updated=await client.query('UPDATE payments SET paid_at=now() WHERE id=$1 RETURNING id,amount,due_date::text AS "dueDate",description,paid_at AS "paidAt"',[req.params.id]);
    await client.query('COMMIT');res.json(updated.rows[0]);
  }catch(error){await client.query('ROLLBACK');next(error)}finally{client.release()}
});
app.delete('/api/payments/:id',async(req,res,next)=>{
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const payment=await client.query('SELECT * FROM payments WHERE id=$1 FOR UPDATE',[req.params.id]);
    if(!payment.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'Pagamento não encontrado.'})}
    const row=payment.rows[0];
    if(row.paid_at){const table=row.vendor_id?'vendors':'expenses',paidColumn=row.vendor_id?'paid_amount':'paid',targetId=row.vendor_id||row.expense_id;await client.query(`UPDATE ${table} SET ${paidColumn}=GREATEST(0,${paidColumn}-$1) WHERE id=$2`,[row.amount,targetId])}
    await client.query('DELETE FROM payments WHERE id=$1',[req.params.id]);await client.query('COMMIT');res.status(204).end();
  }catch(error){await client.query('ROLLBACK');next(error)}finally{client.release()}
});

const decisionColumns='id,title,category,notes,due_date::text AS "dueDate",options,chosen_option AS "chosenOption"';
const decisionError=message=>Object.assign(new Error(message),{decisionValidation:true});
async function validateDecisionOptions(options){
  if(!Array.isArray(options)||options.length<2||options.length>8)throw decisionError('Informe de duas a oito alternativas.');
  const clean=options.map(option=>{
    const name=String(option?.name||'').trim(),note=String(option?.note||'').trim();
    const amount=option?.amount==null||option.amount===''?null:Number(option.amount);
    const vendorId=option?.vendorId==null||option.vendorId===''?null:Number(option.vendorId);
    if(!name||name.length>200||note.length>1000||amount!==null&&(!Number.isFinite(amount)||amount<0)||
      vendorId!==null&&(!Number.isSafeInteger(vendorId)||vendorId<1))throw decisionError('Revise os dados das alternativas.');
    return {name,note,amount,vendorId};
  });
  const ids=[...new Set(clean.map(o=>o.vendorId).filter(Boolean))];
  if(ids.length){
    const result=await pool.query('SELECT id FROM vendors WHERE id=ANY($1::bigint[])',[ids]);
    if(result.rowCount!==ids.length)throw decisionError('Fornecedor não encontrado neste espaço.');
  }
  return clean;
}
app.post('/api/decisions',async(req,res,next)=>{
  try{
    const {title,category='Geral',notes='',dueDate=null,options}=req.body||{};
    if(!String(title||'').trim())throw decisionError('Informe o nome da decisão.');
    const clean=await validateDecisionOptions(options);
    const result=await pool.query(`INSERT INTO decisions (title,category,notes,due_date,options,chosen_option)
      VALUES ($1,$2,$3,$4,$5::jsonb,NULL) RETURNING ${decisionColumns}`,
      [String(title).trim(),category||'Geral',notes||'',dueDate||null,JSON.stringify(clean)]);
    res.status(201).json(result.rows[0]);
  }catch(error){if(error.decisionValidation)return res.status(400).json({error:error.message});next(error)}
});
app.patch('/api/decisions/:id',async(req,res,next)=>{
  try{
    const body=req.body||{};
    const current=await pool.query('SELECT options,chosen_option FROM decisions WHERE id=$1',[req.params.id]);
    if(!current.rowCount)return res.status(404).json({error:'Decisão não encontrada.'});
    const fields=[],values=[];
    const add=(column,value,cast='')=>{values.push(value);fields.push(column+'=$'+values.length+cast)};
    if(body.title!==undefined){
      if(!String(body.title||'').trim())throw decisionError('Informe o nome da decisão.');
      add('title',String(body.title).trim());
    }
    if(body.category!==undefined)add('category',String(body.category||'Geral').trim()||'Geral');
    if(body.notes!==undefined)add('notes',String(body.notes||''));
    if(body.dueDate!==undefined)add('due_date',body.dueDate||null);
    let options=current.rows[0].options;
    if(body.options!==undefined){
      options=await validateDecisionOptions(body.options);
      add('options',JSON.stringify(options),'::jsonb');
    }
    if(body.chosenOption!==undefined||body.options!==undefined){
      const choice=body.chosenOption??null;
      if(choice!==null&&(!Number.isInteger(choice)||choice<0||choice>=options.length))throw decisionError('Opção inválida para esta decisão.');
      add('chosen_option',choice);
    }
    if(!fields.length)return res.status(400).json({error:'Nenhuma alteração enviada.'});
    values.push(req.params.id);
    const result=await pool.query(`UPDATE decisions SET ${fields.join(',')} WHERE id=$${values.length} RETURNING ${decisionColumns}`,values);
    if(!result.rowCount)return res.status(404).json({error:'Decisão não encontrada.'});
    res.json(result.rows[0]);
  }catch(error){if(error.decisionValidation)return res.status(400).json({error:error.message});next(error)}
});
app.delete('/api/decisions/:id',async(req,res,next)=>{try{const result=await pool.query('DELETE FROM decisions WHERE id=$1',[req.params.id]);if(!result.rowCount)return res.status(404).json({error:'Decisão não encontrada.'});res.status(204).end()}catch(error){next(error)}});

const allowedDocuments=new Map([['application/pdf','.pdf'],['image/jpeg','.jpg'],['image/png','.png'],['image/webp','.webp'],['application/vnd.openxmlformats-officedocument.wordprocessingml.document','.docx']]);
function documentCategory(value){
  if(value===undefined||value==='')return 'Geral';
  if(typeof value!=='string'||/[\u0000-\u001f\u007f]/.test(value))return null;
  const category=value.trim();
  return category.length<=80?(category||'Geral'):null;
}
function hasDocumentSignature(buffer,mimeType){
  if(mimeType==='application/pdf')return buffer.subarray(0,5).toString()==='%PDF-';
  if(mimeType==='image/jpeg')return buffer.length>=3&&buffer[0]===0xff&&buffer[1]===0xd8&&buffer[2]===0xff;
  if(mimeType==='image/png')return buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if(mimeType==='image/webp')return buffer.subarray(0,4).toString()==='RIFF'&&buffer.subarray(8,12).toString()==='WEBP';
  if(mimeType==='application/vnd.openxmlformats-officedocument.wordprocessingml.document')return buffer.length>=4&&buffer[0]===0x50&&buffer[1]===0x4b&&buffer[2]===0x03&&buffer[3]===0x04;
  return false;
}
app.post('/api/documents',express.raw({type:[...allowedDocuments.keys()],limit:'8mb'}),async(req,res,next)=>{
  try{
    const mimeType=String(req.headers['content-type']||'').split(';')[0],extension=allowedDocuments.get(mimeType);
    if(!extension||!Buffer.isBuffer(req.body)||req.body.length===0||!hasDocumentSignature(req.body,mimeType))return res.status(400).json({error:'O arquivo não corresponde a um PDF, imagem ou documento Word válido.'});
    const category=documentCategory(req.query.category);
    if(category===null)return res.status(400).json({error:'Informe uma categoria de até 80 caracteres.'});
    const vendorId=req.query.vendorId?Number(req.query.vendorId):null,taskId=req.query.taskId?Number(req.query.taskId):null,expenseId=req.query.expenseId?Number(req.query.expenseId):null;
    const originalName=path.basename(String(req.query.fileName||'documento').replaceAll('\\','/')).slice(0,180),title=String(req.query.title||originalName).trim().slice(0,180),storageName=`${randomUUID()}${extension}`;
    if(storageDriver==='supabase'){
      const {error}=await storageClient.storage.from(storageBucket).upload(storageName,req.body,{contentType:mimeType,upsert:false});
      if(error)throw error;
    }else{
      await mkdir(documentsDir,{recursive:true});
      await writeFile(path.join(documentsDir,storageName),req.body,{flag:'wx'});
    }
    let result;
    try{
      result=await pool.query(`INSERT INTO documents (title,original_name,mime_type,file_size,storage_name,storage_provider,vendor_id,task_id,expense_id,category) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,title,category,original_name AS "originalName",mime_type AS "mimeType",file_size AS "fileSize",vendor_id AS "vendorId",task_id AS "taskId",expense_id AS "expenseId",created_at AS "createdAt"`,[title,originalName,mimeType,req.body.length,storageName,storageDriver,vendorId,taskId,expenseId,category]);
    }catch(error){
      if(storageDriver==='supabase')await storageClient.storage.from(storageBucket).remove([storageName]).catch(()=>{});
      else await unlink(path.join(documentsDir,storageName)).catch(()=>{});
      throw error;
    }
    res.status(201).json(result.rows[0]);
  }catch(error){next(error)}
});
app.patch('/api/documents/:id',async(req,res,next)=>{
  try{
    if(req.body?.category===undefined)return res.status(400).json({error:'Informe a categoria do documento.'});
    const category=documentCategory(req.body.category);
    if(category===null)return res.status(400).json({error:'Informe uma categoria de até 80 caracteres.'});
    const result=await pool.query('UPDATE documents SET category=$1 WHERE id=$2 RETURNING id,category',[category,req.params.id]);
    if(!result.rowCount)return res.status(404).json({error:'Documento não encontrado.'});
    res.json(result.rows[0]);
  }catch(error){next(error)}
});
app.get('/api/documents/:id/file',async(req,res,next)=>{
  try{
    const result=await pool.query('SELECT original_name,mime_type,storage_name,storage_provider FROM documents WHERE id=$1',[req.params.id]);
    if(!result.rowCount)return res.status(404).json({error:'Documento não encontrado.'});
    const document=result.rows[0];
    if(document.storage_provider==='supabase'){
      if(!storageClient)return res.status(503).json({error:'O armazenamento de documentos não está configurado.'});
      const {data,error}=await storageClient.storage.from(storageBucket).download(document.storage_name);
      if(error)throw error;
      res.type(document.mime_type).attachment(document.original_name).send(Buffer.from(await data.arrayBuffer()));
      return;
    }
    res.download(path.join(documentsDir,document.storage_name),document.original_name);
  }catch(error){next(error)}
});
// Temporarily enabled only for an administrator during a controlled migration.
app.post('/api/documents/:id/restore-file',express.raw({type:[...allowedDocuments.keys()],limit:'8mb'}),async(req,res,next)=>{
  if(process.env.ENABLE_DOCUMENT_RESTORE!=='true'||storageDriver!=='local')return res.sendStatus(404);
  if(!can(req.authUser,'access.manage'))return res.status(403).json({error:'Apenas administradores podem restaurar arquivos.'});
  try{
    const {rows:[doc]}=await pool.query('SELECT storage_name,mime_type,file_size FROM documents WHERE id=$1',[req.params.id]);
    if(!doc)return res.sendStatus(404);
    const mime=String(req.headers['content-type']||'').split(';')[0];
    if(!/^[0-9a-f-]{36}\.(pdf|jpg|png|webp|docx)$/i.test(doc.storage_name)||mime!==doc.mime_type||
      !Buffer.isBuffer(req.body)||req.body.length!==doc.file_size||!hasDocumentSignature(req.body,mime))
      return res.status(400).json({error:'O arquivo não corresponde ao documento cadastrado.'});
    const file=path.join(documentsDir,doc.storage_name);
    try{await writeFile(file,req.body,{flag:'wx',mode:0o600})}catch(error){
      if(error.code==='EEXIST')return res.status(409).json({error:'Arquivo já existe.'});
      throw error;
    }
    try{await pool.query("UPDATE documents SET storage_provider='local' WHERE id=$1",[req.params.id])}
    catch(error){await unlink(file).catch(()=>{});throw error}
    res.status(201).json({ok:true});
  }catch(error){next(error)}
});
app.delete('/api/documents/:id',async(req,res,next)=>{
  try{
    const {rows:[document]}=await pool.query('SELECT storage_name,storage_provider FROM documents WHERE id=$1',[req.params.id]);
    if(!document)return res.status(404).json({error:'Documento não encontrado.'});
    if(document.storage_provider==='supabase'){
      if(!storageClient)return res.status(503).json({error:'O armazenamento de documentos não está configurado.'});
      const {error}=await storageClient.storage.from(storageBucket).remove([document.storage_name]);
      if(error)throw error;
    }else{
      try{await unlink(path.join(documentsDir,document.storage_name))}catch(error){if(error.code!=='ENOENT')throw error}
    }
    await pool.query('DELETE FROM documents WHERE id=$1',[req.params.id]);
    res.status(204).end();
  }catch(error){next(error)}
});

app.use('/api',createGuestRouter(pool,resources.guests.columns));
for (const [name, config] of Object.entries(resources)) {
  if(name==='guests')continue;
  app.post(`/api/${name}`, async (req,res,next) => {
    try {
      const entries=Object.entries(config.fields).filter(([key])=>key!=='rsvpToken'&&req.body[key]!==undefined);
      if(name==='guests'&&!entries.some(([key])=>key==='rsvpToken')){entries.push(['rsvpToken','rsvp_token']);req.body.rsvpToken=randomBytes(24).toString('hex')}
      if (!entries.length) return res.status(400).json({error:'Dados obrigatórios ausentes'});
      const cols=entries.map(([,column])=>column), values=entries.map(([key])=>req.body[key]);
      const marks=values.map((_,i)=>`$${i+1}`);
      const result=await pool.query(`INSERT INTO ${config.table} (${cols.join(',')}) VALUES (${marks.join(',')}) RETURNING ${config.columns}`,values);
      res.status(201).json(result.rows[0]);
    } catch(error){next(error);}
  });
  app.patch(`/api/${name}/:id`, async(req,res,next)=>{
    try{
      const entries=Object.entries(config.fields).filter(([key])=>key!=='rsvpToken'&&req.body[key]!==undefined);
      if(!entries.length)return res.status(400).json({error:'Nenhuma alteração enviada'});
      const values=entries.map(([key])=>req.body[key]);
      const sets=entries.map(([,column],i)=>`${column}=$${i+1}`);
      values.push(req.params.id);
      const result=await pool.query(`UPDATE ${config.table} SET ${sets.join(',')} WHERE id=$${values.length} RETURNING ${config.columns}`,values);
      if(!result.rowCount)return res.status(404).json({error:'Registro não encontrado'});
      res.json(result.rows[0]);
    }catch(error){next(error);}
  });
  app.delete(`/api/${name}/:id`,async(req,res,next)=>{
    try{const result=await pool.query(`DELETE FROM ${config.table} WHERE id=$1`,[req.params.id]);if(!result.rowCount)return res.status(404).json({error:'Registro não encontrado'});res.status(204).end();}
    catch(error){next(error);}
  });
}

if(frontendDir){
  const serve=express.static(frontendDir,{index:'index.html',dotfiles:'deny'});
  app.use((req,res,next)=>req.path.startsWith('/api/')?next():serve(req,res,next));
  app.get('/rsvp/:token',(_req,res)=>res.sendFile(path.join(frontendDir,'index.html')));
  app.get('/casamento/:slug',(_req,res)=>res.sendFile(path.join(frontendDir,'index.html')));
}

app.use((error,req,res,_next)=>{
  if(error.code==='23503')return res.status(400).json({error:'O registro vinculado não existe neste espaço.'});
  if(error.code==='23505')return res.status(409).json({error:'Já existe um registro com esses dados.'});
  if(error.status===403)return res.status(403).json({error:error.message});
  console.error(error);
  const status=error.status===413?413:500;
  res.status(status).json({ error: status===413
    ?(req.path==='/api/wedding-site/media'?'A foto ultrapassa o limite de 20 MB.':'O arquivo ultrapassa o limite de 8 MB.')
    :'Não foi possível concluir a operação.' });
});

const port=Number(process.env.PORT||3001);
initialize().then(()=>app.listen(port,'0.0.0.0',()=>console.log(`API Laço ouvindo na porta ${port}`))).catch(error=>{console.error('Falha ao inicializar o banco',error);process.exit(1);});
