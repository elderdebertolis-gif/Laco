import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../backend/package.json',import.meta.url));
const sharp=require('sharp');
const svg=(bg,body,defs='')=>`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs>${defs}</defs><rect width="1600" height="900" fill="${bg}"/>${body}</svg>`;
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const artdeco=svg('#16332f',`<rect width="1600" height="900" fill="url(#grain)"/>
<g fill="none" stroke="#c6a46d" opacity=".72">
${repeat(15,i=>`<path d="M ${-260+i*26} 920 Q ${-100+i*27} 510 ${230+i*20} 380 Q ${480+i*13} 520 ${560+i*17} 920" stroke-width="${i%3===0?3:1.2}"/>`)}
<g transform="translate(1600 0) scale(-1 1)">${repeat(15,i=>`<path d="M ${-260+i*26} 920 Q ${-100+i*27} 510 ${230+i*20} 380 Q ${480+i*13} 520 ${560+i*17} 920" stroke-width="${i%3===0?3:1.2}"/>`)}</g>
<path d="M28 28h1544v844H28z M40 40h1520v820H40z" stroke-width="2"/></g>`,'<pattern id="grain" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M0 0L14 14" stroke="#c6a46d" opacity=".045"/></pattern>');
const rosette=(x,y,r,c)=>`<g transform="translate(${x} ${y})" fill="none" stroke="${c}" stroke-width="1.5">${repeat(8,i=>`<ellipse cx="0" cy="${-r*.48}" rx="${r*.2}" ry="${r*.49}" transform="rotate(${i*45})"/>`)}<circle r="${r*.19}"/></g>`;
const azulejo=svg('#f3f0e5',`<g opacity=".85">${repeat(10,i=>rosette(55+i*166,42,62,'#356a94')+rosette(55+i*166,858,62,'#356a94'))}
${repeat(5,i=>rosette(34,150+i*150,58,'#356a94')+rosette(1566,150+i*150,58,'#356a94'))}</g>
<g fill="none" stroke="#356a94"><rect x="14" y="14" width="1572" height="872" stroke-width="3"/><rect x="26" y="26" width="1548" height="848"/></g>`);
let seed=17;const rand=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646};
const stars=repeat(230,()=>{const x=rand()*1600,y=rand()*900,r=.6+rand()*2.1;return (x>420&&x<1180&&y>210&&y<680)?'':`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#e5c88c" opacity=".8"/>`});
const celestial=svg('url(#sky)',`${stars}<g fill="none" stroke="#d6b67c" opacity=".7" stroke-width="1.5">
<path d="M80 255L170 170 265 205 330 110 405 145 M1210 755l85-90 110 28 85-120 70 40"/>
<circle cx="230" cy="450" r="130"/><circle cx="230" cy="450" r="142" stroke-dasharray="2 8"/>
<path d="M230 300v300M80 450h300M120 340l220 220M120 560l220-220" opacity=".6"/></g>
<g fill="#e5c88c">${[[80,255],[170,170],[265,205],[330,110],[405,145],[1210,755],[1295,665],[1405,693],[1490,573],[1560,613]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4"/>`).join('')}</g>`,'<radialGradient id="sky"><stop stop-color="#263457"/><stop offset="1" stop-color="#10162b"/></radialGradient>');
const sprig=(x,y,angle,s)=>`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${s})"><path d="M0 0Q-35-140 0-320" fill="none" stroke="#77896c" stroke-width="4"/>
${repeat(5,i=>`<path d="M${-12+i*2} ${-45-i*36}q-50-10-55-45q40 7 55 45 M${-12+i*2} ${-45-i*36}q45-12 49-40q-36 4-49 40" fill="#879576" opacity=".8"/>`)}
${repeat(9,i=>`<ellipse cx="${i%2?8:-8}" cy="${-235-i*10}" rx="9" ry="15" transform="rotate(${i%2?24:-24} 0 ${-235-i*10})" fill="${i%3?'#9783b0':'#b5a3c8'}"/>`)}</g>`;
const lavender=svg('#f5f0e7',`<g opacity=".94">${repeat(8,i=>sprig(15+i*25,915+i*10,-32+i*8,.95+(i%3)*.12))}
<g transform="translate(1600 0) scale(-1 1)">${repeat(8,i=>sprig(15+i*25,915+i*10,-32+i*8,.95+(i%3)*.12))}</g></g>`);
const soleil=svg('url(#paper)',`<g fill="none" stroke="#a95848" opacity=".55">
${repeat(12,i=>`<path d="M ${-160+i*22} 900 Q ${20+i*20} ${480+i*12} ${310+i*19} 900" stroke-width="2"/>`)}
<g transform="translate(1600 0) scale(-1 1)">${repeat(12,i=>`<path d="M ${-160+i*22} 900 Q ${20+i*20} ${480+i*12} ${310+i*19} 900" stroke-width="2"/>`)}</g></g>
<circle cx="1360" cy="155" r="96" fill="#d68964" opacity=".75"/><g stroke="#ad604d" opacity=".5">${repeat(18,i=>`<path d="M${1260+i*12} 267h45"/>`)}</g>`,'<linearGradient id="paper" x2="0" y2="1"><stop stop-color="#f9e7d8"/><stop offset="1" stop-color="#edc2a5"/></linearGradient>');
const renda=svg('#f8f4e9',`<g opacity=".55">${repeat(12,i=>rosette(30+i*140,15,58,'#9b8059')+rosette(30+i*140,885,58,'#9b8059'))}
${repeat(5,i=>rosette(12,160+i*145,53,'#9b8059')+rosette(1588,160+i*145,53,'#9b8059'))}</g>
<g fill="none" stroke="#ad956f"><rect x="30" y="30" width="1540" height="840" rx="8"/><rect x="38" y="38" width="1524" height="824" rx="8" stroke-dasharray="2 5"/></g>`);
for(const [name,art] of Object.entries({artdeco,azulejo,celestial,lavanda:lavender,soleil,renda})){
 await fs.writeFile('design/site-themes/'+name+'.svg',art);
 await sharp(Buffer.from(art)).webp({quality:90}).toFile('public/site-themes/'+name+'.webp');
 await sharp(Buffer.from(art)).resize(480).webp({quality:85}).toFile('public/site-themes/'+name+'-thumb.webp');
}
