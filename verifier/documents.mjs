import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function reviewDocuments(report,candidate,inspection){
 const html=candidate.assets['/index.html'].bodyText;
 const controls=[...html.matchAll(/<button\b[^>]*>/g)];
 const button=controls.find(m=>m[0].includes('id="comp-copy-btn"'));
 const target=96*1024;
 const gap=target-120-Buffer.byteLength(html.slice(0,button.index));
 assert.ok(gap>0&&button[0].indexOf('data-uor-role')>120);
 const shifted=' '.repeat(gap)+html;
 const insert=(body,more)=>body.slice(0,body.indexOf('</body>'))+more+body.slice(body.indexOf('</body>'));
 const examples=[
   ['original',html],['divided control',shifted],
   ['late control',insert(shifted,'<button>Unbound</button>')],
   ['late style',insert(html,'<p style="color:red">test</p>')],
   ['missing controller',html.replace('/manager-app.js','/other.js')],
   ['oversize',html+'Ω'.repeat(1<<19)]];
 const cases=examples.map(([id,body],i)=>{
   const bytes=Buffer.byteLength(body);
   assert.ok(bytes>target);
   if(i===2||i===3)assert.ok(Buffer.byteLength(body.split(i===2?'<button>Unbound':'<p style=')[0])>target);
   const problems=[];
   if(i>1)problems.push('index.html failed in-Prism HTML5/DTCG provenance or role check');
   if(i)problems.push('Bundle manifest BLAKE3 digest mismatch (tamper detected) for /index.html');
   return {id,bytes,sha256:sha(body),problems};
 });
 assert.deepEqual(report,{bundleSha256:inspection.bundleSha256,runs:['native','portable'].map(engine=>({engine,cases}))});
 return {bytes:cases[0].bytes,engines:2,examples:cases.length,markupFindings:4,digestFindings:5};
}
