// Reproduce both phases from public inputs. Never search a deployment for
// identities, state, release signatures, configuration or approval data.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve,dirname} from 'node:path';
import {assemble as released} from '../foundation/delivery/prepare.mjs';
import {assemble} from './assemble.mjs';
const sha=text=>createHash('sha256').update(text).digest('hex');
const local=name=>new URL(name,import.meta.url);
export function packagePrism(destination){
 const base=resolve(destination),files=new Map();
 const write=(name,data)=>{
   if(files.has(name))throw Error('Repeated installation path');
   const file=join(base,name);
   mkdirSync(dirname(file),{recursive:true,mode:0o755});
   writeFileSync(file,data,{flag:'wx',mode:0o644});
   files.set(name,sha(data));
 };
 mkdirSync(base,{mode:0o755});
 const parent='publisher/foundation/',next='publisher/ledger/';
 mkdirSync(join(base,'publisher'),{mode:0o755});
 const prior=released(fileURLToPath(local('../cloudflare/worker/shim52.mjs')),join(base,parent));
 const sums=readFileSync(join(base,parent,'SHA256SUMS'),'utf8');
 if(sha(sums)!==prior)throw Error('Changed issuer package');
 files.set(parent+'SHA256SUMS',prior);
 for(const line of sums.trimEnd().split('\n')){
   const [hash,path]=line.split('  ');
   if(!/^[0-9a-f]{64}$/.test(hash)||!path||sha(readFileSync(join(base,parent,path)))!==hash)
     throw Error('Changed issuer input');
   files.set(parent+path,hash);
 }
 for(const item of ['verifier/ledger-genesis.mjs','models/ledger-genesis.json'])
   write(parent+'issuer/'+item,readFileSync(local('../../'+item)));
 write(parent+'activation.mjs',readFileSync(local('./activation.mjs')));
 for(const item of ['runtime.mjs','installation.mjs','commission.mjs'])
   write(next+item,readFileSync(local('./'+item)));
 const host=assemble();
 if(sha(host)!=='cc2524fcc6f5d5c5851fff4303ea984f605db2f595b55134a065da7adf2caa67')
   throw Error('Changed ledger translator');
 write(next+'host.mjs',host);
 for(const item of ['ledger-transition','ledger-membership','ledger-transition-app','ledger-transition-emission','ledger-transition-receipt'])
   write('models/'+item+'.json',readFileSync(local('../../models/'+item+'.json')));
 const paths=[...files.keys()].sort();
 const declaration=JSON.parse(readFileSync(local('../../models/ledger-installation.json')));
 const model={...declaration,files:paths.map(path=>({path,sha256:files.get(path)}))};
 for(const file of [model.entry,model.grantModel,model.continuity.commission,...model.phases.map(p=>p.host)])
   if(!files.has(file))throw Error('Undeclared installation input');
 write('installation.json',JSON.stringify(model,null,2)+'\n');
 const manifest=[...files.keys()].sort().map(name=>files.get(name)+'  '+name+'\n').join('');
 writeFileSync(join(base,'SHA256SUMS'),manifest,{flag:'wx',mode:0o644});
 return {model,sha256:sha(manifest)};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.length!==3)throw Error('Expected an unused release directory');
 console.log(packagePrism(process.argv[2]).sha256+'  SHA256SUMS');
}
