// One-time import of the last intact 7.9.0 module into a source-bearing seed.
// Preserve all function numbers of the base module and its existing host ABI.
import fs from 'node:fs';
import {execFileSync as run} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read = p => fs.readFileSync(p, 'utf8');
const wasm = 'work/merged.wasm';
assert.equal(createHash('sha256').update(fs.readFileSync(wasm)).digest('hex'), 'f196b0b56345c56fafa5a91c2ee1ac655b9e309e6469c281d224db4886a23f11');
const print = p => run('wasm-tools',['print',p],{maxBuffer:32e6,encoding:'utf8'});
const base = print(wasm);
const ext = print('build/compiler.wasm');
function extractTopForms(wat) {
  const forms = [];
  let i = 0;
  const n = wat.length;
  const skipWsAndComments = () => {
    while (i < n) {
      if (/\s/.test(wat[i])) { i++; continue; }
      if (wat[i] === ";" && wat[i + 1] === ";") { while (i < n && wat[i] !== "\n") i++; continue; }
      if (wat[i] === "(" && wat[i + 1] === ";") { const e = wat.indexOf(";)", i + 2); i = e >= 0 ? e + 2 : n; continue; }
      break;
    }
  };
  skipWsAndComments();
  if (!wat.startsWith("(module", i)) throw new Error("Expected (module");
  i += 7;
  while (i < n) {
    skipWsAndComments();
    if (i >= n || wat[i] === ")") break;
    if (wat[i] !== "(") { i++; continue; }
    const start = i;
    let depth = 0, inStr = false;
    while (i < n) {
      const ch = wat[i];
      if (inStr) {
        if (ch === "\\") { i += 2; continue; }
        if (ch === '"') inStr = false;
        i++;
      } else {
        if (ch === '"') { inStr = true; i++; }
        else if (ch === ";" && wat[i + 1] === ";") { while (i < n && wat[i] !== "\n") i++; }
        else if (ch === "(" && wat[i + 1] === ";") { const e = wat.indexOf(";)", i + 2); i = e >= 0 ? e + 2 : n; }
        else if (ch === "(") { depth++; i++; }
        else if (ch === ")") { depth--; i++; if (depth === 0) break; }
        else i++;
      }
    }
    forms.push("  " + wat.slice(start, i));
  }
  return forms;
}
const forms = extractTopForms(base), extra = extractTopForms(ext);
const group = (arr,k) => arr.filter(s=>s.trimStart().startsWith('('+k+' '));
const types = group(forms,'type'), imports = group(forms,'import');
const signature = s=>s.slice(s.indexOf('(func'));
const number = (s,re)=>Number(s.match(re)[1]);
const oldExports=group(forms,'export');
const symbols = new Map(['edge_init','edge_step'].map(n=>[n,oldExports.find(s=>s.includes('"'+n+'"')).match(/func (\d+)/)[1]]));
// The compiler and application use one digest operation. The span
// registry checks the original body and replaces it before a release build.
const digestSlot=Number(Object.entries(JSON.parse(fs.readFileSync('bootstrap/spans.json'))).find(([,v])=>v.name==='digestHex')[0]);
assert.equal(digestSlot,193);
symbols.set('digest_hex',imports.length+digestSlot);
const tt=group(extra,'type').map(s=>{
  let i=types.findIndex(t=>signature(t)===signature(s));
  if(i<0){i=types.length;types.push(s)}
  return i;
});
for (const s of group(extra,'import')) {
  const [,mod,n,sym]=s.match(/"([^"]+)" "([^"]+)" \(func (\$\S+)/);
  if(mod==='base' && n==='workspace_part_bytes')continue;
  if(mod==='base' && n==='workspace_transition'){symbols.set(sym,'$workspace_transition');continue}
  const i = mod==='base' ? symbols.get(n) : imports.findIndex(t=>t.includes('"uor_host" "'+n+'"'));
  assert.ok(i>=0,'unknown import '+s);
  symbols.set(sym,i);
}
const chunkFn='$workspace_part_bytes';
for(const row of group(extra,'import')) {
 if(row.includes('"base" "workspace_part_bytes"')) symbols.set(row.match(/\(func (\$\S+)/)[1],chunkFn);
}
const globals=group(forms,'global');
assert.equal(group(extra,'global').length,1);
const funcs=group(extra,'func').map(s=>s.replace(/\(type (\d+)\)/g,(_,i)=>'(type '+tt[i]+')')
  .replace(/\bcall (\$\S+)/g,(a,n)=>symbols.has(n)?'call '+symbols.get(n):a));
// Preserve the private symbols for seed migration only. They never enter a served asset.
fs.writeFileSync('build/compiler-symbols.json',JSON.stringify(funcs.map((row,i)=>[row.match(/\(func (\$\S+)/)[1],435+i])));
const exported=oldExports.map(s=>s.replace(/"edge_(init|step)" \(func \d+\)/,(_,n)=>'"edge_'+n+'" (func $workspace_'+n+')'));
exported.push('(export "workspace_transition" (func $workspace_transition))');
funcs.push('(func $workspace_transition (type 2) (param i32 i32) (result i32) i32.const -1)');
exported.push('(export "workspace_part_bytes" (func $workspace_part_bytes))');
funcs.push('(func $workspace_part_bytes (type 3) (result i32) i32.const 24000)');
const pages=number(group(extra,'memory')[0],/;\) (\d+)/);
assert.ok(pages>32 && group(extra,'table').length===0);
const inherited=group(forms,'func');
// A private span compiled from the model. Only HTML still uses the old caller.
assert.equal(inherited.length,434);
funcs.unshift('(func $private_identity_markup (type 11) (param i32 i32 i32 i32 i32) unreachable)');
for(const [index,ptr,n,owner] of [[263,1054398,12,0]]){
  const lookup=new RegExp('i32.const '+ptr+'\\s+i32.const '+n+'\\s+call 226\\b','g');
  assert.equal([...inherited[index].matchAll(lookup)].length,1);
  inherited[index]=inherited[index].replace(lookup,()=> 'i32.const '+owner+'\n i32.const 0\n call $private_identity_markup');
}
const out=['(module',...types,...imports,'(memory '+pages+')',...globals,...group(extra,'global'),...exported,
  ...inherited,...funcs,...group(forms,'data'),...group(extra,'data'),')'].join('\n');
fs.writeFileSync('build/linked.wat',out);
run('wasm-tools',['parse','build/linked.wat','-o','build/linked.wasm']);
run('wasm-tools',['strip','-a','build/linked.wasm','-o','build/seed.wasm']);
run('wasm-tools',['validate','build/seed.wasm']);
// The source graph contains typed functions with editable WAT instructions, never machine code.
const parts=extractTopForms(print('build/seed.wasm'));
const graph={
  types:group(parts,'type').map(s=>['param','result'].map(k=>s.match(new RegExp('\\('+k+' ([^)]*)\\)'))?.[1].split(' ')||[])),
  imports:group(parts,'import').map(s=>[s.split('"')[3],number(s,/type (\d+)/)]),
  pages,
  globals:group(parts,'global').map(s=>number(s,/i32.const (\d+)/)),
  exports:group(parts,'export').map(s=>[s.split('"')[1],s.includes('(memory ')?2:0,number(s,/(?:memory|func) (\d+)/)]),
  functions:group(parts,'func').map(s=>{
    const [head,...lines]=s.trim().split('\n');
    let locals=[];
    if(lines[0].trim().startsWith('(local ')) locals=lines.shift().trim().slice(7,-1).split(' ');
    assert.equal(lines.pop().trim(),')');
    return {type:number(head,/type (\d+)/), locals, body:lines.map(s=>s.split(';;')[0].replace(/\(;@\d+;\)/g,'').trim().replace(/ +/g,' ')).join('\n')};
  }),
  data:group(parts,'data').map(s=>{
    const [,off,val]=s.match(/\(i32.const (\d+)\) "(.*)"\)$/s);
    const bytes=[];
    for(let i=0;i<val.length;i++){
      if(val[i]!=='\\'){assert.ok(val.charCodeAt(i)<128);bytes.push(val.charCodeAt(i));continue}
      const c=val[++i], escapes={n:10,r:13,t:9,'"':34,'\\':92,"'":39};
      if(c in escapes)bytes.push(escapes[c]);
      else {const b=Number.parseInt(val.slice(i,i+2),16);assert.ok(Number.isInteger(b));bytes.push(b);i++}
    }
    return [Number(off),Buffer.from(bytes).toString('latin1')];
  })
};
fs.writeFileSync('build/module.json',JSON.stringify(graph));
console.log('Seed',graph.functions.length,'functions,',pages,'pages');
