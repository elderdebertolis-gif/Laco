import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'dist');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.woff2':'font/woff2','.webp':'image/webp'};
const security={
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

http.createServer(async(req,res)=>{
  for(const [name,value] of Object.entries(security))res.setHeader(name,value);
  let url;
  try{url=new URL(req.url,'http://localhost')}catch{res.writeHead(400).end();return}
  if(url.pathname==='/api/auth/setup'){res.writeHead(404).end();return}
  if(url.pathname.startsWith('/api/')){
    const upstream=http.request({hostname:'api',port:3001,path:url.pathname+url.search,method:req.method,headers:req.headers},response=>{
      res.writeHead(response.statusCode,response.headers);response.pipe(res);
    });
    upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502,{'Content-Type':'application/json'});res.end('{"error":"API indisponível."}')});
    req.pipe(upstream);return;
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
  let pathname;
  try{pathname=decodeURIComponent(url.pathname)}catch{res.writeHead(400).end();return}
  let file=path.resolve(root,'.'+pathname);
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return}
  let info;
  try{info=await stat(file)}catch{}
  if(!info?.isFile()){
    if(path.extname(pathname)){res.writeHead(404).end();return}
    file=path.join(root,'index.html');
  }
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
  res.setHeader('Cache-Control',file.includes(path.sep+'assets'+path.sep)?'public, max-age=31536000, immutable':'no-cache');
  if(req.method==='HEAD'){res.writeHead(200).end();return}
  const stream=createReadStream(file);
  stream.on('error',()=>{if(!res.headersSent)res.writeHead(404);res.end()});
  stream.pipe(res);
}).listen(5173,'0.0.0.0',()=>console.log('Laço disponível na porta 5173'));
