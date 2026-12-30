import { CHECKLIST_VERSION, DEFAULT_WEDDING_TASKS, INVITE_PARTNER_TASK_TITLE, checklistDueDate } from './wedding-checklist.js';

export async function ensureChecklist(pool){
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    await seedChecklist(client);
    await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
  finally{client.release()}
}

export async function seedChecklist(client){
    await client.query("SELECT pg_advisory_xact_lock(hashtext('checklist:' || current_setting('app.tenant_id')))");
    const exists=await client.query('SELECT 1 FROM settings WHERE id=1');
    if(!exists.rowCount)await client.query('INSERT INTO settings (id) VALUES (1)');
    const {rows:[settings]}=await client.query('SELECT wedding_date::text,task_checklist_version FROM settings WHERE id=1');
    if(settings.task_checklist_version<3){
      const {rows}=await client.query('SELECT id,title FROM tasks WHERE is_default=true');
      const existing=new Map(rows.map(task=>[task.title,task.id]));
      for(const task of DEFAULT_WEDDING_TASKS){
        const values=[task.title,task.category,checklistDueDate(settings.wedding_date,task.phase),task.timelineGroup,task.essential,task.position,task.providerCategory];
        const id=existing.get(task.title);
        if(id){
          await client.query('UPDATE tasks SET category=$2,due_date=$3,timeline_group=$4,is_essential=$5,position=$6,provider_category=$7 WHERE id=$1',[id,...values.slice(1)]);
        }else{
          await client.query(`INSERT INTO tasks (title,category,due_date,done,timeline_group,is_essential,is_default,position,provider_category)
            VALUES ($1,$2,$3,false,$4,$5,true,$6,$7)`,values);
        }
      }
      await client.query("UPDATE tasks SET action_key='invite-partner' WHERE is_default=true AND title=$1",[INVITE_PARTNER_TASK_TITLE]);
      await client.query('UPDATE settings SET task_checklist_initialized=true,task_checklist_version=$1 WHERE id=1',[CHECKLIST_VERSION]);
    }else if(settings.task_checklist_version<4){
      // Keep existing task edits and deletions intact when adding the new first task.
      await client.query('UPDATE tasks SET position=position+1 WHERE is_default=true AND position IS NOT NULL');
      await client.query(`INSERT INTO tasks (title,category,due_date,done,timeline_group,is_essential,is_default,position,action_key)
        VALUES ($1,'Planejamento',$2,false,'De 10 a 12 meses',true,true,1,'invite-partner')`,
        [INVITE_PARTNER_TASK_TITLE,checklistDueDate(settings.wedding_date,'10-12')]);
      await client.query('UPDATE settings SET task_checklist_initialized=true,task_checklist_version=$1 WHERE id=1',[CHECKLIST_VERSION]);
    }
}
