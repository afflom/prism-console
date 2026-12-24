// The last size pass. It shortens local names in nested functions too, which
// compact-browser.mjs and compact-edge-scopes.mjs leave alone. Functions with an
// independent review keep their exact bodies.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {shortLocals} from './local-names.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
import {reviewedOwners} from '../verifier/reviewed-owners.mjs';
const app='/manager-app.js',edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
// #35's testnet-ledger.mjs finds its places in these by their text.
const translatorPorts=['execEffect','runKernelRequest','compareIsolated'];
const pack=x=>Buffer.from(JSON.stringify(x)),hash=x=>createHash('sha256').update(x).digest('hex');
// Shorten one emitted module and put the same edits into its library pieces.
function shorten(text,pieces,keep){
 const at=pieces.map(piece=>{const start=text.indexOf(piece);assert.ok(start>=0&&start===text.lastIndexOf(piece),'Repeated piece '+piece.slice(0,60));return [start,start+piece.length]});
 const {text:out,reverse,edits}=shortLocals(text,keep,at);
 const changed=pieces.map((piece,i)=>{
   const [from,to]=at[i];let body='',last=from;
   for(const e of edits)if(e.start>=from&&e.end<=to){body+=text.slice(last,e.start)+e.to;last=e.end}
   return body+text.slice(last,to);
 });
 return {out,reverse,changed};
}
export function installNestedLocals(bundle,lib){
 const {controller,edgeHost}=lib.drivers,keep=[...reviewedOwners(bundle),...translatorPorts];
 const slots=[...controller.keys()].filter(i=>typeof controller[i]==='string'&&!/^@prism:\w+@$/.test(controller[i])&&controller[i].includes('function'));
 const browser=shorten(bundle.assets[app].bodyText,slots.map(i=>controller[i]),keep);
 slots.forEach((slot,i)=>{controller[slot]=browser.changed[i]});
 // Projections inside a piece split it. Each side is a piece of its own.
 const marks=/(@prism:\w+@)/,sides=edgeHost.map(piece=>piece.split(marks)),flat=sides.flatMap((list,p)=>list.flatMap((text,i)=>text&&!marks.test(text)&&text.includes('function')?[[p,i]]:[]));
 const translator=shorten(bundle.assets[edge].bodyText,flat.map(([p,i])=>sides[p][i]),keep);
 flat.forEach(([p,i],n)=>{sides[p][i]=translator.changed[n]});
 sides.forEach((list,p)=>{edgeHost[p]=list.join('')});
 return {browser,translator};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const option=name=>process.argv[process.argv.indexOf('--'+name)+1],raw=readFileSync(option('bundle')),base=JSON.parse(raw);
 const host=await loadHost(base.assets[edge].bodyText),{assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText)),{browser,translator}=installNestedLocals(base,lib);
 source.library='blake3:'+host.blake3Hex(pack(lib));assets.set(sourcePath,{body:pack(source)});assets.set(library,{body:pack(lib)});
 const r=await (await boot(host,wasmBytes,assets))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent.code);
 const {bundle}=r.structuredContent,out=pack(bundle);
 assert.ok(bundle.wasmBase64===base.wasmBase64,'Changed Wasm');
 assert.ok(bundle.assets[app].bodyText===browser.out&&bundle.assets[edge].bodyText===translator.out);
 parse(browser.out,{ecmaVersion:'latest',sourceType:'module'});
 writeFileSync(option('out'),out);writeFileSync(option('out').replace(/\.json$/,'-map.json'),pack({controller:browser.reverse,edge:translator.reverse}));
 console.log(hash(raw).slice(0,8),raw.length,'->',hash(out),out.length,raw.length-out.length);
 console.log(measureEvidenceCapacity(bundle).availableForBothBodiesBytes,'bytes left for both evidence documents');
}
