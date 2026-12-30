import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

if(!process.stdin.isTTY)throw new Error('Execute em um terminal interativo.');
let muted=false;
const output=new Writable({write(chunk,_encoding,done){if(!muted)process.stdout.write(chunk);done()}});
output.isTTY=true;
const rl=createInterface({input:process.stdin,output,terminal:true});
async function ask(label,secret=false){
  process.stdout.write(label);
  muted=secret;
  try{return (await rl.question('')).trim()}
  finally{muted=false;if(secret)process.stdout.write('\n')}
}
const local=(process.env.LOCAL_API_URL||'http://localhost:3001').replace(/\/$/,'');
const sessions=[];
async function login(base,email,password){
  const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});
  if(!r.ok)throw new Error('Falha no login. Confira as credenciais.');
  const {token}=await r.json();sessions.push([base,token]);return token;
}
async function request(base,token,path,options={}){
  return fetch(base+'/api'+path,{...options,headers:{...options.headers,Authorization:'Bearer '+token}});
}
try{
  const input=await ask('Endereço HTTPS da Northflank: ');
  const url=new URL(input);
  if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Informe somente a origem HTTPS.');
  const remote=url.origin;
  const email=await ask('E-mail do administrador local: ');
  const localToken=await login(local,email,await ask('Senha local: ',true));
  const remoteEmail=await ask('E-mail do administrador hospedado: ');
  const remoteToken=await login(remote,remoteEmail,await ask('Senha hospedada: ',true));
  const [a,b]=await Promise.all([request(local,localToken,'/bootstrap'),request(remote,remoteToken,'/bootstrap')]);
  if(!a.ok||!b.ok)throw new Error('Não foi possível consultar os documentos.');
  const source=(await a.json()).documents,destination=(await b.json()).documents;
  if(!Array.isArray(source)||!Array.isArray(destination))throw new Error('Verifique as permissões de documentos.');
  for(const doc of source){
    const match=destination.find(d=>String(d.id)===String(doc.id));
    if(!match||match.originalName!==doc.originalName||Number(match.fileSize)!==Number(doc.fileSize)||match.mimeType!==doc.mimeType)
      throw new Error('Metadados divergentes no documento '+doc.id+'. Restaure o banco antes dos arquivos.');
    const download=await request(local,localToken,'/documents/'+doc.id+'/file');
    if(!download.ok)throw new Error('Falha ao baixar documento '+doc.id);
    const upload=await request(remote,remoteToken,'/documents/'+doc.id+'/restore-file',{method:'POST',headers:{'Content-Type':doc.mimeType},body:await download.arrayBuffer()});
    if(upload.status===409){console.log('Já existe: '+doc.id);continue}
    if(!upload.ok)throw new Error('Falha ao restaurar documento '+doc.id+' (HTTP '+upload.status+').');
    console.log('Restaurado: '+doc.id);
  }
  console.log('Concluído. Confira os arquivos na aplicação e desative ENABLE_DOCUMENT_RESTORE.');
}catch(error){console.error(error.message);process.exitCode=1}
finally{
  for(const [base,token] of sessions)await request(base,token,'/auth/logout',{method:'POST'}).catch(()=>{});
  rl.close();
}
