import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { DEFAULT_PROFILES } from './profiles.js';
import { seedChecklist } from './checklist-seed.js';

const context = new AsyncLocalStorage();
const legacyId = '00000000-0000-4000-8000-000000000001';
const dataTables = ['settings','tasks','tables_plan','guests','expenses','vendors','wedding_timeline','payments','documents','decisions'];
const scopedTables = [...dataTables,'tenant_profiles','tenant_members','tenant_invites'];
const scopedIdentifier = new RegExp('(?<![\\w.])(' + scopedTables.join('|') + ')(?![\\w])','g');

// Use views in the existing public schema. Managed PostgreSQL accounts may
// own their tables without having CREATE permission on the database itself.
function scopedQuery(client,sql,values){
  // Keep SQL string literals and quoted column aliases unchanged.
  const query=sql.split(/('(?:''|[^'])*'|"(?:""|[^"])*")/g)
    .map((part,i)=>i%2?part:part.replace(scopedIdentifier,'public.laco_tenant_$1')).join('');
  return client.query(query,values);
}

export const withTenant = (id, fn) => context.run(id, fn);

// Each connection is pinned to one tenant for its entire lifetime. The views
// enforce the filter and reject inserts or updates outside that tenant.
export function tenantPool(db) {
  async function connect() {
    const id = context.getStore();
    if (!id) throw new Error('Tenant context required');
    const client = await db.connect();
    try {
      await client.query("SELECT set_config('app.tenant_id',$1,false)", [id]);
    } catch (error) { client.release(true); throw error; }
    return {
      query: (sql,values) => scopedQuery(client,sql,values),
      release: () => {
        // Discard the connection if a transaction was left open or reset fails.
        client.query('ROLLBACK').then(() => client.query('RESET ALL')).then(
          () => client.release(), () => client.release(true),
        );
      },
    };
  }
  return {
    connect,
    async query(...args) {
      const client = await connect();
      try { return await client.query(...args); }
      finally { client.release(); }
    },
  };
}

export async function seedProfiles(client, tenantId) {
  for (const profile of DEFAULT_PROFILES) {
    await client.query(`INSERT INTO public.tenant_profiles (tenant_id,id,name,description,permissions)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT (tenant_id,id) DO NOTHING`,
    [tenantId,profile.id,profile.name,profile.description,profile.permissions]);
  }
}

export async function migrateTenancy(db) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('laco-tenancy-v1'))");
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.tenants (
        id uuid PRIMARY KEY, name text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS public.tenant_profiles (
        tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
        id text NOT NULL, name text NOT NULL, description text NOT NULL DEFAULT '',
        permissions text[] NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (tenant_id,id), UNIQUE (tenant_id,name)
      );
      CREATE TABLE IF NOT EXISTS public.tenant_members (
        tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
        user_id bigint NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
        role text NOT NULL, active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id,user_id),
        FOREIGN KEY (tenant_id,role) REFERENCES public.tenant_profiles(tenant_id,id)
      );
      CREATE TABLE IF NOT EXISTS public.tenant_invites (
        id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
        email text NOT NULL, role text NOT NULL, token_hash text NOT NULL UNIQUE,
        expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY (tenant_id,role) REFERENCES public.tenant_profiles(tenant_id,id)
      );
      ALTER TABLE public.app_sessions ADD COLUMN IF NOT EXISTS tenant_id uuid;
    `);
    const done = await client.query("SELECT 1 FROM public.app_migrations WHERE id='tenancy-v1'");
    if (!done.rowCount) {
      const legacy = await client.query(`SELECT EXISTS(SELECT 1 FROM public.app_users)
        OR EXISTS(SELECT 1 FROM public.settings) OR EXISTS(SELECT 1 FROM public.tasks)
        OR EXISTS(SELECT 1 FROM public.guests) AS present`);
      if (legacy.rows[0].present) {
        await client.query("INSERT INTO public.tenants (id,name) VALUES ($1,'Casamento atual') ON CONFLICT DO NOTHING",[legacyId]);
        await client.query(`INSERT INTO public.tenant_profiles (tenant_id,id,name,description,permissions,created_at)
          SELECT $1,id,name,description,permissions,created_at FROM public.app_profiles ON CONFLICT DO NOTHING`,[legacyId]);
        await client.query(`INSERT INTO public.tenant_members (tenant_id,user_id,role,active)
          SELECT $1,id,role,is_active FROM public.app_users ON CONFLICT DO NOTHING`,[legacyId]);
        await client.query('UPDATE public.app_sessions SET tenant_id=$1 WHERE tenant_id IS NULL',[legacyId]);
      }
      for (const table of dataTables) {
        await client.query(`ALTER TABLE public.${table} ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE`);
        await client.query(`UPDATE public.${table} SET tenant_id=$1 WHERE tenant_id IS NULL`,[legacyId]);
        await client.query(`ALTER TABLE public.${table} ALTER COLUMN tenant_id SET NOT NULL,
          ALTER COLUMN tenant_id SET DEFAULT nullif(current_setting('app.tenant_id',true),'')::uuid`);
      }
      await client.query('ALTER TABLE public.settings DROP CONSTRAINT settings_pkey, ADD PRIMARY KEY (tenant_id,id)');
      for (const table of ['tasks','tables_plan','expenses','vendors']) {
        await client.query(`CREATE UNIQUE INDEX IF NOT EXISTS ${table}_tenant_id_idx ON public.${table}(tenant_id,id)`);
      }
      const links = [
        ['guests','table_id','tables_plan','SET NULL'],['tasks','vendor_id','vendors','SET NULL'],
        ['wedding_timeline','vendor_id','vendors','SET NULL'],['payments','vendor_id','vendors','CASCADE'],
        ['payments','expense_id','expenses','CASCADE'],['documents','vendor_id','vendors','SET NULL'],
        ['documents','task_id','tasks','SET NULL'],['documents','expense_id','expenses','SET NULL'],
      ];
      for (const [table,column,target,action] of links) {
        const deletion = action === 'SET NULL' ? `SET NULL (${column})` : action;
        await client.query(`ALTER TABLE public.${table} ADD CONSTRAINT ${table}_tenant_${column}_fk
          FOREIGN KEY (tenant_id,${column}) REFERENCES public.${target}(tenant_id,id) ON DELETE ${deletion}`);
      }
      await client.query(`ALTER TABLE public.app_sessions ADD CONSTRAINT app_sessions_membership_fk
        FOREIGN KEY (tenant_id,user_id) REFERENCES public.tenant_members(tenant_id,user_id) ON DELETE CASCADE`);
      await client.query('ALTER TABLE public.app_sessions ALTER COLUMN tenant_id SET NOT NULL');
      await client.query("INSERT INTO public.app_migrations (id) VALUES ('tenancy-v1')");
    }
    for (const table of scopedTables) {
      await client.query(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`);
      const policy=await client.query(`SELECT 1 FROM pg_policies WHERE schemaname='public'
        AND tablename=$1 AND policyname='tenant_isolation'`,[table]);
      if(!policy.rowCount)await client.query(`CREATE POLICY tenant_isolation ON public.${table}
        USING (tenant_id = nullif(current_setting('app.tenant_id',true),'')::uuid)
        WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id',true),'')::uuid)`);
      await client.query(`CREATE OR REPLACE VIEW public.laco_tenant_${table} AS SELECT * FROM public.${table}
        WHERE tenant_id = nullif(current_setting('app.tenant_id',true),'')::uuid WITH LOCAL CHECK OPTION`);
    }
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK').catch(()=>{}); throw error; }
  finally { client.release(); }
}

export async function createTenant(client, name, userId) {
  const id = randomUUID();
  await client.query('INSERT INTO public.tenants (id,name) VALUES ($1,$2)',[id,name]);
  await seedProfiles(client,id);
  await client.query("INSERT INTO public.tenant_members (tenant_id,user_id,role) VALUES ($1,$2,'admin')",[id,userId]);
  // The caller owns the transaction, including the initial checklist.
  await client.query("SELECT set_config('app.tenant_id',$1,true)",[id]);
  await seedChecklist({query:(sql,values)=>scopedQuery(client,sql,values)});
  return id;
}
