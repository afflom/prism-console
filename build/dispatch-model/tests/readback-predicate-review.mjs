// Compare the emitted predicate interpreter with the six expressions
// on the original pinned distribution, including UTF-16 code unit limits.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
const sha=data=>createHash('sha256').update(data).digest('hex');
function image(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin,name);
 const {assets}=JSON.parse(raw);
 const script=assets['/manager-app.js'].bodyText;
 const model=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.journeyReadback;
 const {body}=parse(script,{ecmaVersion:'latest',sourceType:'module'});
 const bindings=body.flatMap(n=>n.declarations??[]).filter(d=>d.id.name==='readback');
 assert.equal(bindings.length,1);
 const {start,end}=bindings[0].init;
 assert.deepEqual(JSON.parse(script.slice(start,end)),model);
 function code(name){
  const functions=body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===name);
  assert.equal(functions.length,1,name);
  const [n]=functions;
  return script.slice(n.start,n.end);
 }
 return {model,code};
}
// Frozen from 9caff52f. The original model is also checked with --control.
const expressions={
 page:'^[^]{36}$',record:'^[a-f0-9]{80}$',revision:'^[a-f0-9]{64}$',
 kappa:'^blake3:[a-f0-9]{64}$',name:'^[a-z][a-z0-9-]{0,47}$',filled:'^[^]'
};
const bases={page:'p'.repeat(36),kappa:'blake3:'+'a'.repeat(64),record:'0'.repeat(80),
 revision:'1'.repeat(64),name:'a'.repeat(48),filled:'x'};
function verify({model,code}){
 const names=['graphValue','readbackRule'];
 if(model.shapes)names.push('readbackShape');
 const program=names.map(code).join('\n');
 if(model.shapes)assert.doesNotMatch(program,/RegExp/);
 const evaluate=Function('readback',program+'\nreturn readbackRule')(model);
 let cases=0;
 for(const [name,pattern] of Object.entries(expressions)){
  const reference=new RegExp(pattern);
  function compare(value){
   const expected=typeof value==='string'&&reference.test(value);
   assert.equal(evaluate({value},'like value '+name),expected,name+' '+JSON.stringify(value));
   cases++;
  }
  for(const v of [true,false,null,undefined,1,{},[],['a'],'','\n','\0','😀','a\n','a\r','Δ','a-b0','blake3:'])compare(v);
  for(let n=0;n<90;n++)for(const c of ['a','f','z','0','-','\n','😀'])for(const prefix of ['','blake3:'])compare(prefix+c.repeat(n));
  const base=bases[name];
  compare(base);
  for(let i=0;i<base.length;i++)for(let c=0;c<=128;c++)compare(base.slice(0,i)+String.fromCharCode(c)+base.slice(i+1));
 }
 return cases;
}
if(process.argv.includes('--control')){
 const control=image('drawer-collection-control','9caff52fa51ad91ff4dadeda11fe4c6c295d0a062e183a73cec6f4e24935d482');
 assert.deepEqual(control.model.patterns,expressions);
 console.log('Control comparisons',verify(control));
}
const corrected=image('ordered-readback','c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67');
assert.deepEqual(Object.keys(corrected.model.shapes),Object.keys(expressions));
assert.equal(verify(corrected),46368);
for(const change of [s=>s.page.least--,s=>s.record.chars+='z',s=>s.revision.most++,
                     s=>s.kappa.prefix='blake2:',s=>s.name.first+='0',s=>s.filled.least++]){
 const model=structuredClone(corrected.model);
 change(model.shapes);
 assert.throws(()=>verify({...corrected,model}),{code:'ERR_ASSERTION',operator:'strictEqual'});
}
console.log('Ordered readback passed 46368 comparisons and detected six changed predicates');
const shared=image('shared-browser','51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb');
assert.deepEqual(shared.model,corrected.model);
assert.equal(verify(shared),46368);
console.log('Shared browser passed 46368 comparisons');
