import assert from 'node:assert/strict';
import {lstatSync,mkdirSync,readdirSync,realpathSync} from 'node:fs';
import {basename,dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';

export function demandOptions(args){
 const [mode,...rest]=args;
 assert.ok(['--smoke','--serve'].includes(mode),'Expected --smoke or --serve');
 const audience=rest.length&&!rest[0].startsWith('--')?rest.shift():undefined;
 assert.ok(mode==='--smoke'||audience,'Supply the registered Google client ID');
 if(!rest.length)return {mode,audience};
 assert.ok(rest.length===2&&rest[0]==='--j30-evidence'&&isAbsolute(rest[1]),
  'Expected --j30-evidence followed by an absolute directory');
 return {mode,audience,evidence:rest[1]};
}

function outside(root,target){
 const rel=relative(root,target);
 return rel==='..'||rel.startsWith('..'+sep);
}
export function reviewDirectory(evidence,exportDirectory,checkout=resolve(import.meta.dirname,'../../..')){
 if(evidence===undefined)return join(exportDirectory,'review');
 assert.ok(isAbsolute(evidence),'Use an absolute J-30 evidence directory');
 const workspace=dirname(exportDirectory),target=resolve(evidence);
 const disjoint=(a,b)=>assert.ok(outside(a,b)&&outside(b,a),
  'Keep J-30 evidence separate from the checkout and the entire disposable workspace');
 for(const root of [checkout,workspace])disjoint(root,target);
 // Resolve the parent before creating anything. A leaf symlink, existing
 // record or broad directory mode must never be changed by the capture store.
 const real=join(realpathSync(dirname(target)),basename(target));
 for(const root of [checkout,workspace])disjoint(realpathSync(root),real);
 if(!lstatSync(real,{throwIfNoEntry:false}))mkdirSync(real,{mode:0o700});
 const stat=lstatSync(real);
 assert.ok(stat.isDirectory()&&stat.uid===process.getuid()&&(stat.mode&0o777)===0o700,
  'J-30 evidence requires a private directory owned by the operator (0700)');
 assert.equal(readdirSync(real).length,0,'Use an empty directory for each J-30 capture');
 return real;
}
