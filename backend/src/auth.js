import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const DUMMY_PASSWORD_HASH = `scrypt$32768$8$1$${'00'.repeat(16)}$${'00'.repeat(KEY_LENGTH)}`;

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function validateAccount(email, password) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email))) throw new Error('Informe um e-mail válido.');
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) throw new Error('A senha precisa ter entre 12 e 128 caracteres.');
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, KEY_LENGTH, SCRYPT_OPTIONS);
  return `scrypt$32768$8$1$${salt.toString('hex')}$${Buffer.from(derived).toString('hex')}`;
}

export async function verifyPassword(password, encoded) {
  try {
    const [scheme, n, r, p, saltHex, keyHex] = String(encoded || '').split('$');
    if (scheme !== 'scrypt' || Number(n) !== 32768 || Number(r) !== 8 || Number(p) !== 1 || !saltHex || !keyHex) return false;
    const expected = Buffer.from(keyHex, 'hex');
    const derived = Buffer.from(await scrypt(String(password || ''), Buffer.from(saltHex, 'hex'), expected.length, SCRYPT_OPTIONS));
    return expected.length === derived.length && timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

export async function createUser(pool, email, password, { name = '', role = 'organizer' } = {}) {
  validateAccount(email, password);
  const profile=await pool.query('SELECT id FROM app_profiles WHERE id=$1',[role]);
  if (!profile.rowCount) throw new Error('Perfil inválido.');
  const displayName=String(name||'').trim().slice(0,100)||normalizeEmail(email).split('@')[0];
  const passwordHash = await hashPassword(password);
  const { rows } = await pool.query(
    'INSERT INTO app_users (email,password_hash,display_name,role) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING id,email,display_name AS name,role,is_active AS active',
    [normalizeEmail(email), passwordHash, displayName, role],
  );
  if (!rows.length) throw new Error('Já existe uma conta com esse e-mail.');
  return rows[0];
}

export function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}
