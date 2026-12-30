import pg from 'pg';
import { createUser } from './auth.js';
import { createTenant } from './tenancy.js';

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
  const spaceName = (await prompt('Nome do casamento: ')).trim();
  if(!spaceName||spaceName.length>120)throw new Error('Informe um nome de casamento de até 120 caracteres.');
  const password = await prompt('Senha (12 a 128 caracteres, não será exibida): ', true);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const user=await createUser(client,email,password,{name,role:'admin'});
    await createTenant(client,spaceName,user.id);
    await client.query('COMMIT');
    process.stdout.write('Conta e espaço criados: '+user.email+'\n');
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
  finally{client.release()}
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
