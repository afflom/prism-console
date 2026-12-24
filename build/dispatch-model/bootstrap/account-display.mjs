// Build a separate development image from #35's running publisher.
import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import account from '../models/account-display.json' with {type:'json'};
const pack=x=>Buffer.from(JSON.stringify(x));
const hash=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/publisher-combined-view.json');
assert.equal(hash(raw),'dc37ea013f4ced337c78c79717ce95154e64f56db7994d28936bce71bb581703');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
const display=source.models['/artifacts/console-ui-model.json'].configuration.display;
assert.ok(!display.account);
display.account=account;
const parts=lib.drivers.controller;
const index=parts.findIndex(p=>typeof p==='string'&&p.includes('const ROLES='));
assert.ok(index>=0);
let code=parts[index];
function swap(before,after){
 assert.equal(code.split(before).length,2,before.slice(0,45));
 code=code.replace(before,()=>after);
}
swap("const ROLES={maintainer:'Account Owner',member:'Sovereign Member',operator:'Workspace Operator',contributor:'Member'};",
 'const ROLES=config.display.account.roles;');
swap(JSON.stringify(account.avatars).replaceAll('"',"'"),' config.display.account.avatars');
const begin=code.indexOf('function syncQuickControls()');
const end=code.indexOf('=state.fontScale;}',begin);
assert.ok(begin>=0&&end>begin);
swap(code.slice(begin,end+'=state.fontScale;}'.length),readFileSync('src/account-display.js','utf8'));
parts[index]=code;
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const call=await boot(host,wasmBytes,assets);
const r=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!r.isError,r.structuredContent.code);
assert.equal(r.structuredContent.releaseReady,false);
parse(r.structuredContent.bundle.assets['/manager-app.js'].bodyText,{ecmaVersion:'latest',sourceType:'module'});
const child=pack(r.structuredContent.bundle);
assert.ok(child.length<8388608);
writeFileSync('build/account-display.json',child);
console.log(hash(child),child.length);
