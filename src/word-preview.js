// Read only the main document text from a DOCX ZIP. No embedded HTML is rendered.
const maxXmlBytes=16*1024*1024;
export async function readWordPreview(blob){
  const buffer=await blob.arrayBuffer(),view=new DataView(buffer),bytes=new Uint8Array(buffer);
  const fail=()=>{throw new Error('Não foi possível visualizar este arquivo Word. Use Baixar para abri-lo.')};
  let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){
    if(view.getUint32(i,true)===0x06054b50&&i+22+view.getUint16(i+20,true)===bytes.length){end=i;break}
  }
  if(end<0)fail();
  let cursor=view.getUint32(end+16,true),entry=null;
  const count=view.getUint16(end+10,true),decoder=new TextDecoder();
  for(let n=0;n<count;n++){
    if(cursor+46>end||view.getUint32(cursor,true)!==0x02014b50)fail();
    const nameLength=view.getUint16(cursor+28,true),extra=view.getUint16(cursor+30,true),comment=view.getUint16(cursor+32,true);
    if(cursor+46+nameLength+extra+comment>end)fail();
    const name=decoder.decode(bytes.subarray(cursor+46,cursor+46+nameLength));
    if(name==='word/document.xml'){
      entry={flags:view.getUint16(cursor+8,true),method:view.getUint16(cursor+10,true),
        compressed:view.getUint32(cursor+20,true),size:view.getUint32(cursor+24,true),offset:view.getUint32(cursor+42,true)};
      break;
    }
    cursor+=46+nameLength+extra+comment;
  }
  if(!entry||entry.flags&1||entry.size>maxXmlBytes||entry.offset+30>bytes.length||
    view.getUint32(entry.offset,true)!==0x04034b50)fail();
  const start=entry.offset+30+view.getUint16(entry.offset+26,true)+view.getUint16(entry.offset+28,true);
  if(start+entry.compressed>bytes.length)fail();
  const compressed=bytes.subarray(start,start+entry.compressed);
  let xmlBytes;
  if(entry.method===0)xmlBytes=compressed;
  else if(entry.method===8&&typeof DecompressionStream!=='undefined'){
    const reader=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const chunks=[];let length=0;
    try{
      while(true){
        const {value,done}=await reader.read();if(done)break;
        length+=value.length;if(length>maxXmlBytes){await reader.cancel();fail()}
        chunks.push(value);
      }
    }finally{reader.releaseLock()}
    xmlBytes=new Uint8Array(length);let offset=0;
    for(const chunk of chunks){xmlBytes.set(chunk,offset);offset+=chunk.length}
  }else fail();
  if(xmlBytes.length!==entry.size||xmlBytes.length>maxXmlBytes)fail();
  const xml=decoder.decode(xmlBytes);
  if(/<!DOCTYPE/i.test(xml))fail();
  const document=new DOMParser().parseFromString(xml,'application/xml');
  if(document.querySelector('parsererror'))fail();
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const paragraphs=[...document.getElementsByTagNameNS(ns,'p')].map(p=>
    [...p.getElementsByTagNameNS(ns,'*')].map(node=>node.localName==='t'?node.textContent:
      node.localName==='tab'?'\t':node.localName==='br'||node.localName==='cr'?'\n':'').join(''));
  return paragraphs.length?paragraphs:['Documento sem texto para exibir.'];
}
