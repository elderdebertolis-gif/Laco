const asciiName=(value,max)=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toUpperCase().replace(/[^A-Z0-9 ]/g,'').trim().slice(0,max);
const tlv=(id,value)=>id+String(value.length).padStart(2,'0')+value;
export function crc16(value){
  let crc=0xffff;
  for(let i=0;i<value.length;i++){
    crc^=value.charCodeAt(i)<<8;
    for(let bit=0;bit<8;bit++)crc=(crc&0x8000)?((crc<<1)^0x1021)&0xffff:(crc<<1)&0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4,'0');
}
// Sem valor, o convidado informa a quantia no aplicativo do banco.
export function pixPayload(config,cents){
  const key=String(config?.key||'').trim(),name=asciiName(config?.recipient,25),city=asciiName(config?.city,15);
  if(!/^[\x21-\x7e]{1,77}$/.test(key)||!name||!city||
    (cents!==undefined&&(!Number.isSafeInteger(cents)||cents<=0||cents>99999999999)))return '';
  const merchant=tlv('00','br.gov.bcb.pix')+tlv('01',key);
  const payload=tlv('00','01')+tlv('26',merchant)+tlv('52','0000')+tlv('53','986')+
    (cents===undefined?'':tlv('54',(cents/100).toFixed(2)))+tlv('58','BR')+tlv('59',name)+tlv('60',city)+tlv('62',tlv('05','***'))+'6304';
  return payload+crc16(payload);
}
