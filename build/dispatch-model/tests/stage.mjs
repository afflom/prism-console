import {parse} from 'acorn';
import {candidatePath} from './candidate-path.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {scriptStatements,checkScriptStatements} from './script-staging.mjs';
import {inspectStage} from '../verifier/stage.mjs';
import {loadHost} from './runtime.mjs';
import fs from 'node:fs';
import {parseWat,printWat} from '../verifier/wat.mjs';
const fileArg=process.argv.indexOf('--bundle');
const bytes=fs.readFileSync(fileArg<0?candidatePath('child'):process.argv[fileArg+1]);
const bundle=JSON.parse(bytes);
// Frame checks do not execute the browser modules. Refuse malformed
// JavaScript before instantiating any part of the distribution.
function checkModules(assets){
 for(const path of ['/manager-app.js','/artifacts/edge-translator-shim.js','/sw.js']){
   assert.equal(typeof assets[path]?.bodyText,'string',path);
   parse(assets[path].bodyText,{ecmaVersion:'latest',sourceType:'module'});
 }
}
checkModules(bundle.assets);
assert.throws(()=>checkModules({...bundle.assets,'/manager-app.js':{
 bodyText:'for(const [image,initials]ofconfig.display.account.avatars){}'
}}),SyntaxError);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const kernel=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const wat=printWat(Buffer.from(bundle.wasmBase64,'base64'),18<<20);
const exports=['codec.unpack','stage.head','stage.document','admission.stage'].map(name=>{
 const slot=kernel.functions.findIndex(f=>f.service===name);
 assert.ok(slot>=0);return '(export "'+name+'" (func '+(kernel.imports.length+slot)+'))';
});
const inspect=parseWat(wat.slice(0,wat.lastIndexOf(')'))+exports.join('\n')+')');
const scripts=scriptStatements(bundle),checks=[];
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const compiled=portable?{parsed:host.parseWasmPortable(inspect)}:await host.compileKernel(inspect);
 const instance=await host.instantiateKernel(compiled,env.imports);
 env.attach(instance);
 const result=inspectStage(instance.exports.memory,x=>env.alloc(x),x=>env.get(x),name=>instance.exports[name]);
 assert.equal(result,86);
 assert.deepEqual(checkScriptStatements({table:scripts.table,rows:[scripts.control]},env,instance.exports),
   [{path:'/manager-app.js',index:1,total:3,code:'BRITTLE_ADMISSION_PATTERN_FORBIDDEN'}]);
 const rejected=checkScriptStatements(scripts,env,instance.exports);
 checks.push(rejected);
 console.log(portable?'Portable':'Native',scripts.rows.length,'script chunks, refusals',rejected);
 console.log(portable?'Portable':'Native',result,'independent frame, statement and model admission checks');
}
assert.deepEqual(checks[1],checks[0],'Native and portable script admission differ');
assert.deepEqual(checks[0],[],'Script staging refused');
console.log('Bundle SHA-256',createHash('sha256').update(bytes).digest('hex'));
