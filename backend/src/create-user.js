import pg from 'pg';
import { createUser } from './auth.js';

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

function prompt(label, hidden = false) {
  if (!process.stdin.isTTY) throw new Error('Execute este comando em um terminal interativo.');
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    let value = '';
    process.stdout.write(label);
    input.setRawMode(true);
    input.resume();
    const finish = (error) => {
      input.setRawMode(false);
      input.off('data', onData);
      process.stdout.write('\n');
      if (error) reject(error); else resolve(value);
    };
    const onData = chunk => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003') return finish(new Error('Operação cancelada.'));
        if (character === '\r' || character === '\n') return finish();
        if (character === '\u007f' || character === '\b') value = value.slice(0, -1);
        else if (character >= ' ' && character !== '\u007f') value += character;
      }
    };
    input.on('data', onData);
  });
}

try {
  const name = await prompt('Nome da pessoa: ');
  const email = await prompt('E-mail da conta: ');
  const password = await prompt('Senha (12 a 128 caracteres, não será exibida): ', true);
  const {rows:profiles}=await pool.query('SELECT id,name FROM app_profiles ORDER BY name');
  for(const profile of profiles)process.stdout.write(profile.name+' · '+profile.id+'\n');
  const defaultProfile=profiles.find(profile=>profile.id==='organizer')||profiles[0];
  const role = (await prompt('ID do perfil (Enter para '+defaultProfile.name+'): ')) || defaultProfile.id;
  const user = await createUser(pool, email, password, { name, role });
  process.stdout.write(`Conta criada: ${user.email}\n`);
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
