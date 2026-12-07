import {readFileSync,readdirSync,statSync} from 'node:fs';import {join} from 'node:path';import YAML from 'yaml';
const walk=d=>readdirSync(d).flatMap(f=>{const p=join(d,f);return statSync(p).isDirectory()?walk(p):/\.mdx?$/.test(f)?[p]:[]});
const c={};const tags={};let n=0;
for(const col of ['notes','links','articles'])for(const f of walk('src/data/'+col)){const r=readFileSync(f,'utf8');const m=r.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);const d=YAML.parse(m[1]);if(d.draft)continue;n++;
const hs=new Set([...m[2].matchAll(/https?:\/\/([^/\s)>"']+)/g)].map(x=>x[1].replace(/^www\./,'')));if(d.link)hs.add(new URL(d.link).hostname.replace(/^www\./,'')+'*');
for(const h of hs)(c[h]||=[]).push(col[0]);for(const t of d.tags||[])(tags[t]||=[]).push(col[0]+(d.pubDate+'').slice(0,7));}
console.log(n);console.log(Object.entries(c).filter(([h,v])=>v.length>1||!h.endsWith('*')).sort((a,b)=>b[1].length-a[1].length).slice(0,60).map(([h,v])=>h+' '+v.join('')).join('\n'));
console.log('---TAGS');console.log(Object.entries(tags).sort((a,b)=>b[1].length-a[1].length).map(([t,v])=>`${t} ${v.length} [${[...new Set(v.map(x=>x[0]))].join('')}] latest ${v.map(x=>x.slice(1)).sort().at(-1)} first ${v.map(x=>x.slice(1)).sort()[0]}`).join('\n'));
