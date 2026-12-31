const fail=(status,message)=>Object.assign(new Error(message),{httpStatus:status});
const validTable=id=>id===null||((typeof id==='number'||typeof id==='string')&&/^\d+$/.test(String(id))&&Number.isSafeInteger(Number(id))&&Number(id)>0);

// All seat assignments for a space share the same transaction lock.
export async function lockSeating(client){
  await client.query("SELECT pg_advisory_xact_lock(hashtext('seating:' || current_setting('app.tenant_id')))");
}

async function checkCapacity(client,tableId,needed,{group=null,partners=false}={}){
  if(!validTable(tableId))throw fail(400,'Mesa inválida.');
  if(tableId===null)return;
  const table=await client.query('SELECT seats FROM tables_plan WHERE id=$1',[tableId]);
  if(!table.rowCount)throw fail(404,'Mesa não encontrada neste espaço.');
  const guests=await client.query(`SELECT count(*)::int AS n FROM guests
    WHERE table_id=$1 AND status='confirmed' AND ($2::uuid IS NULL OR invitation_group<>$2)`,[tableId,group]);
  const couple=await client.query('SELECT first_partner_table_id,second_partner_table_id FROM settings WHERE id=1');
  const row=couple.rows[0]||{};
  const partnersHere=partners?0:[row.first_partner_table_id,row.second_partner_table_id].filter(id=>id!=null&&Number(id)===Number(tableId)).length;
  if(guests.rows[0].n+partnersHere+needed>Number(table.rows[0].seats))
    throw fail(409,'Não há lugares suficientes para acomodar o grupo nesta mesa.');
}

export async function seatInvitation(client,group,tableId){
  await lockSeating(client);
  const members=await client.query("SELECT id FROM guests WHERE invitation_group=$1 AND status='confirmed'",[group]);
  if(!members.rowCount)throw fail(400,'Confirme o convite antes de escolher uma mesa.');
  await checkCapacity(client,tableId,members.rowCount,{group});
  await client.query("UPDATE guests SET table_id=$1 WHERE invitation_group=$2 AND status='confirmed'",[tableId,group]);
}

export async function seatCouple(client,tableId){
  await lockSeating(client);
  const {rows:[settings]}=await client.query('SELECT first_partner_name,second_partner_name FROM settings WHERE id=1');
  if(!settings)throw fail(404,'Espaço não encontrado.');
  const count=[settings.first_partner_name,settings.second_partner_name].filter(name=>name?.trim()).length;
  if(!count)throw fail(400,'Cadastre os nomes dos noivos no espaço.');
  await checkCapacity(client,tableId,count,{partners:true});
  await client.query(`UPDATE settings SET first_partner_table_id=CASE WHEN first_partner_name<>'' THEN $1::bigint ELSE NULL END,
    second_partner_table_id=CASE WHEN second_partner_name<>'' THEN $1::bigint ELSE NULL END WHERE id=1`,[tableId]);
}
