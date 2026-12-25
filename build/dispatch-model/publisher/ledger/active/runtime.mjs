// Build only. Use the signed release's exact translator, custody UI, issuer
// and routes. Carry over only the reviewed UOR device transaction machinery.
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {participantPackage} from '../participant-package.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const bundlePin='feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb';
const kernelPin='ed0aab03b8901612bc5f8ecda8d452bba1b6049e9d1e4ea01c01192736b3a357';
function check(ok){if(!ok)throw Error('Unexpected Prism 1.52.1 participant input')}
function at(source,needle){
 const index=source.indexOf(needle);
 check(index>=0&&index===source.lastIndexOf(needle));
 return index;
}
function section(source,start,end){
 const a=at(source,start),b=at(source,end);
 check(a<b);
 return source.slice(a,b);
}
function replace(source,needle,value){
 at(source,needle);
 return source.replace(needle,()=>value);
}

function deviceTranslator(shim,reviewed,previousPin,length){
 const grants=text=>section(text,'async function transactGrant(','async function openGrant(');
 const handles=text=>section(text,'return{alloc,get,attach,imports','}function publisherHost(');
 check(sha(shim)==='8919b0bbbae929f566d500fa9f062e96c5f77b7685511d1f8df7c364adb640b1');
 check(sha(reviewed)==='ce2906135ecdbce24159afe8dbbf1fe65ede5e9bbe58d22e5b053a26c439b540');
 // Refuse a change to the issuer, session semantics, or guest ABI.
 check(section(shim,'async function openGrant(','async function signDraftContent(')===
       section(reviewed,'async function openGrant(','async function signDraftContent('));
 const frame=handles(reviewed);
 check(handles(shim)==='return{alloc,get,attach,imports};'&&frame.endsWith('}};'));
 const projected=reviewed.slice(at(reviewed,'export async function createSessionProject('));
 const guest=replace(replace(projected,previousPin,kernelPin),'byteLength!==1547417','byteLength!=='+length);
 const active=replace(replace(shim,grants(shim),grants(reviewed)),handles(shim),frame);
 return replace(active,'renderBootstrapAnchorHtml,serveEntry};}',
   'renderBootstrapAnchorHtml,serveEntry,applyDeviceGrant};}')+'\n'+guest;
}

export function assembleRuntime(bundleBytes){
 check(bundleBytes instanceof Uint8Array&&bundleBytes.byteLength===8307068);
 const raw=Buffer.from(bundleBytes);
 check(sha(raw)===bundlePin);
 const {manifest,assets,wasmBase64}=JSON.parse(raw),wasm=Buffer.from(wasmBase64,'base64');
 check(manifest.sha256===kernelPin&&manifest.bytes===wasm.length&&sha(wasm)===kernelPin);
 const files=participantPackage();
 const descriptor=files.get('participant.json');
 check(sha(descriptor)==='9e9df86ab66871f41254fbdf6729f8ab6e904521ae92e6a04aea8849d347bcde');
 const spec=JSON.parse(descriptor);
 files.delete('participant.json');
 const source=deviceTranslator(assets['/artifacts/edge-translator-shim.js'].bodyText,
   files.get('translator.mjs').toString(),spec.requires.guestSha256,wasm.length);
 check(sha(source)==='ade4bafb0bbf3b623a1d3e4a1f8a4e99be89d022a93799f95acab3142c25af3d');
 files.set('translator.mjs',Buffer.from(source));
 files.set('session.wasm',wasm);
 spec.entry='participant.mjs';
 files.set(spec.entry,readFileSync(new URL('./participant.mjs',import.meta.url)));
 spec.requires.guestSha256=kernelPin;
 spec.files=Array.from(files.keys()).sort().map(path=>({path,sha256:sha(files.get(path))}));
 files.set('participant.json',Buffer.from(JSON.stringify(spec,null,2)+'\n'));
 check(sha(files.get('participant.json'))==='5246011d4d7f0bba0c57c853a543f7fbc405617b00729be6a49493da7364a168');
 return files;
}

// Local, verification-only export. Never merge with an existing installation.
export function writeRuntime(bundleBytes,destination){
 const files=assembleRuntime(bundleBytes);
 mkdirSync(destination,{mode:0o700});
 const put=(name,bytes)=>writeFileSync(join(destination,name),bytes,{mode:0o600,flag:'wx'});
 for(const [name,bytes] of files)put(name,bytes);
 put('SHA256SUMS',Array.from(files,([name,bytes])=>sha(bytes)+'  '+name+'\n').join(''));
 return sha(files.get('participant.json'));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.length!==4)throw Error('Expected final-bundle.json and a new private output directory');
 console.log(writeRuntime(readFileSync(process.argv[2]),process.argv[3])+'  participant.json');
}
