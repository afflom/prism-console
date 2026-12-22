// Check archived bytes, then check the files returned by the MCP handler on
// each engine. A model-only fork changes all three binary encoders together.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {crc32,inflateSync} from 'node:zlib';
import {boot} from './runtime.mjs';
const digest=s=>createHash('sha256').update(s).digest();
const kappa=data=>'blake3:'+Buffer.from(blake3(data)).toString('hex');
export function formatCases(contracts){
 const seeds=['','uor://雪',...Array.from({length:17},(_,i)=>kappa(Buffer.from(String(i))))];
 const checks={260:[],319:[]};
 for(const id of [259,260,261,285])contracts[id]=seeds.map(s=>[s]);
 for(const seed of seeds)checks[260].push(bytes=>assert.deepEqual(Buffer.from(bytes),digest(seed)));
 const escapes={'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'};
 contracts[319]=[];
 for(const s of ['','&<>\'"','Δ · 🧰 <>','x'.repeat(4094)+'☃','"'.repeat(16384),'x'.repeat(131072),'雪'.repeat(43691)]){
   const expected=Buffer.byteLength(s)>131072?'[text too long]':s.replace(/[&<>"']/g,x=>escapes[x]);
   contracts[319].push([s]);checks[319].push(output=>assert.equal(output,expected));
 }
 return checks;
}
function parseImage(bytes,width){
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 let pos=8;
 const contents={};
 for(const kind of ['IHDR','IDAT','IEND']){
   const n=bytes.readUInt32BE(pos),end=pos+8+n;
   assert.equal(bytes.toString('ascii',pos+4,pos+8),kind);
   assert.equal(crc32(bytes.subarray(pos+4,end)),bytes.readUInt32BE(end));
   contents[kind]=bytes.subarray(pos+8,end);pos=end+4;
 }
 assert.equal(pos,bytes.length);
 assert.equal(contents.IEND.length,0);
 assert.equal(contents.IHDR.readUInt32BE(),width);
 assert.equal(contents.IHDR.readUInt32BE(4),8);
 assert.deepEqual([...contents.IHDR.subarray(8)],[8,2,0,0,0]);
 const raw=inflateSync(contents.IDAT,{maxOutputLength:512});
 assert.equal(raw.length,8*(width*3+1));
 for(let row=0;row<8;row++)assert.equal(raw[row*(width*3+1)],0);
 return raw;
}
export function readZip(data,files){
 const names=['bagit.txt','manifest-sha256.txt','data/audio/midi','data/audio/wave','data/image/svg+xml','data/image/png'];
 let pos=0,manifest='';
 const entries={};
 for(const name of names){
   assert.equal(data.readUInt32LE(pos),0x04034b50);
   assert.equal(data.readUInt16LE(pos+8),0);
   const len=data.readUInt32LE(pos+18),n=data.readUInt16LE(pos+26);
   const start=pos+30+n+data.readUInt16LE(pos+28);
   assert.equal(data.toString('utf8',pos+30,pos+30+n),name);
   const value=entries[name]=data.subarray(start,start+len);
   assert.equal(crc32(value),data.readUInt32LE(pos+14));
   if(name.startsWith('data/')){
     assert.ok(value.equals(files[name.slice(5)]),name);
     manifest+=digest(value).toString('hex')+'  '+name+'\n';
   }
   pos=start+len;
 }
 assert.equal(entries['manifest-sha256.txt'].toString(),manifest);
 assert.equal(data.readUInt32LE(pos),0x02014b50);
 assert.equal(data.readUInt32LE(data.length-22),0x06054b50);
 assert.equal(data.readUInt16LE(data.length-12),names.length);
 assert.equal(data.readUInt32LE(data.length-6),pos);
}
export async function exerciseFormats({host,decoded,source,caller,graph}){
 const prismModel=source.models['/artifacts/console-ui-model.json'].builtInPrisms.find(p=>p.prism==='prism-compiler');
 const edits=Object.entries({'media.notes':{velocity:47},'media.wave':{sampleRate:16000},'media.raster':{width:6,red:17}})
    .map(([service,changes])=>({op:'setProjection',service,value:{...source.runtime.services[service].output,...changes}}));
 const child=await caller({action:'rebuild_workspace',context:{view:'bundle',expectedSource:graph.structuredContent.sourceBlake3,edits}});
 assert.ok(!child.isError,child.structuredContent.code);
 const b=child.structuredContent.bundle,fork=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fork');
 const outputs=[];
 for(const version of [decoded,fork]){
   const changed=version===fork;
   for(const portable of [false,true]){
     const invoke=await boot(host,version.wasmBytes,version.assets,portable);
     const files={};
     for(const accept of ['image/png','audio/wave','audio/midi','image/svg+xml','application/zip']){
       const reply=await invoke({prismModel,accept},'prism_render_media');
       const r=reply.structuredContent;
       assert.equal(r.rendered,true);assert.equal(r.status,200);
       const file=files[accept]=r.isBinary?Buffer.from(r.bodyBase64,'base64'):Buffer.from(r.bodyText);
       assert.equal(file.length,r.bytes);assert.equal(kappa(file),r.blake3);
       assert.equal(r.emissionReceipt.outputBlake3,r.blake3);
       assert.equal(r.emissionReceipt.sourceModelKappa,r.modelKappa);
     }
     const image=parseImage(files['image/png'],changed?6:8);
     if(changed)assert.equal(image[1],17);
     const wave=files['audio/wave'],midi=files['audio/midi'];
     assert.equal(wave.toString('ascii',0,4),'RIFF');assert.equal(wave.readUInt32LE(4),wave.length-8);
     assert.equal(wave.toString('ascii',8,16),'WAVEfmt ');assert.equal(wave.readUInt32LE(24),changed?16000:8000);
     assert.equal(wave.readUInt32LE(40),wave.length-44);
     assert.equal(midi.toString('ascii',0,4),'MThd');assert.equal(midi.toString('ascii',14,18),'MTrk');
     assert.equal(midi.readUInt32BE(18),midi.length-22);
     for(let j=22;j<54;j+=8)assert.equal(midi[j+3],changed?47:88);
     readZip(files['application/zip'],files);
     outputs.push(files);
   }
 }
 assert.deepEqual(outputs[0],outputs[1]);assert.deepEqual(outputs[2],outputs[3]);
 for(const key of ['image/png','audio/wave','audio/midi','application/zip'])assert.ok(!outputs[0][key].equals(outputs[2][key]));
 console.log('Replayed 20 MCP media responses across original and edited models. PNG, WAVE, MIDI, ZIP payloads and their receipts checked.');
}
