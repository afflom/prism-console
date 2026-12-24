// Independently check the four literal loads affected by a shorter declaration.
// Only the verifier uses the packaged assembler. Generation stays in Prism.
import assert from 'node:assert/strict';
import {printWat,parseWat} from '../verifier/wat.mjs';
import {testnetProgram} from '../verifier/protocol.mjs';
import {sourcePath} from './runtime.mjs';

const path='/artifacts/runtime-capabilities.json';
const size=s=>Buffer.byteLength(s);
const quote=text=>Array.from(Buffer.from(text),b=>
 b>=32&&b<127&&b!==34&&b!==92?String.fromCharCode(b):'\\'+b.toString(16).padStart(2,'0')).join('');

export function projectKernel(bundle,caps){
 const wasm=Buffer.from(bundle.wasmBase64,'base64');
 const prior=bundle.assets[path].bodyText,next=JSON.stringify(caps);
 if(next===prior)return wasm;
 const delta=size(next)-size(prior);
 assert.equal(delta,-2,'Expected two false to true changes');
 const literals=[prior,bundle.assets['/artifacts/prism-media-projections.json'].bodyText,
  bundle.assets['/artifacts/emission-policy.json'].bodyText,'uor://prism/prisms/mcp-gmi'];
 const printed=printWat(wasm,16<<20);
 assert.ok(parseWat(printed,16<<20).equals(wasm),'Kernel cannot round trip exactly');
 const lines=printed.split('\n');
 const embedded=quote(prior);
 const start=lines.findIndex(l=>l.startsWith('  (data ')&&l.endsWith('"'+embedded+'")'));
 assert.ok(start>=0,'Missing embedded declaration');
 let address;
 for(const [i,text] of literals.entries()){
  const match=lines[start+i].match(/^  \(data \(;\d+;\) \(i32\.const (\d+)\) "(.*)"\)$/);
  assert.ok(match&&match[2]===quote(text),'Unexpected embedded value '+i);
  if(!i)address=Number(match[1]);
  assert.equal(Number(match[1]),address,'Non-contiguous declaration literals');
  const loads=lines.flatMap((line,k)=>line.trim()==='i32.const '+address&&
   lines[k+1].trim()==='i32.const '+size(text)&&lines[k+2].trim()===(i===3?'call 392':'call 15')?[k]:[]);
  assert.equal(loads.length,1,'Changed number of declaration loads');
  const [at]=loads;
  if(!i){
   lines[at+1]=lines[at+1].replace(String(size(prior)),String(size(next)));
   lines[start]=lines[start].replace(match[2],()=>quote(next));
  }else{
   for(const k of [at,start+i])lines[k]=lines[k].replace('i32.const '+address,'i32.const '+(address+delta));
  }
  address+=size(text);
 }
 return parseWat(lines.join('\n'),16<<20);
}

export function projectManager(bundle,source){
 const text=bundle.assets['/manager-app.js'].bodyText;
 const before=testnetProgram(JSON.parse(bundle.assets[sourcePath].bodyText));
 assert.equal(text.split(before).length,2,'Expected one reviewed Testnet program');
 return text.replace(before,()=>testnetProgram(source));
}
