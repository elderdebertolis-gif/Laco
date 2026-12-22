import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;
const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'wedding-documents';
const documentsDir = process.env.DOCUMENTS_DIR || '/data/documents';

if (!databaseUrl || !supabaseUrl || !supabaseSecretKey) {
  throw new Error('Configure DATABASE_URL, SUPABASE_URL e SUPABASE_SECRET_KEY antes de migrar arquivos.');
}

const pool = new Pool({ connectionString: databaseUrl });
const supabase = createClient(supabaseUrl, supabaseSecretKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
let migrated = 0;
let skipped = 0;

try {
  const { rows } = await pool.query(`SELECT id,storage_name,mime_type FROM documents WHERE storage_provider='local' ORDER BY id`);
  for (const document of rows) {
    const localPath = path.join(documentsDir, document.storage_name);
    const bytes = await readFile(localPath);
    const { error } = await supabase.storage.from(bucket).upload(document.storage_name, bytes, {
      contentType: document.mime_type,
      upsert: true,
    });
    if (error) throw new Error(`Falha ao enviar o documento ${document.id}: ${error.message}`);
    const updated = await pool.query(`UPDATE documents SET storage_provider='supabase' WHERE id=$1 AND storage_provider='local'`, [document.id]);
    if (updated.rowCount) migrated += 1;
    else skipped += 1;
  }
  process.stdout.write(`Migração concluída: ${migrated} arquivo(s) movido(s), ${skipped} já atualizado(s).\n`);
} finally {
  await pool.end();
}
