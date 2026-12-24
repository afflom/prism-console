import {marker as signingMarker,signingParts} from './draft-signing.mjs';
import {expandDriverGroups,usesDisplaySession} from './driver-instructions.mjs';
import {edgeProtocol} from './protocol.mjs';
import {signedPieces} from './compact-image.mjs';
import {recoveryBinding} from './recovery.mjs';
// Independent reference printer. Resolve only operands defined earlier in the
// same function. Never load or execute the candidate's translator here.
import {canonical} from './canonical.mjs';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
const words={
 tuple:'[@0]',fallback:'(@0??@1)',lowerText:'(@0).toLowerCase()',positiveSize:'(Number.isSafeInteger(@0)&&@0>0)',hexDigest:'/^[0-9a-f]{64}$/.test(@0)',absentValue:'(@0===undefined)',
 await:'(await @0)',asyncEach:'async @0=>{@1}',pair:'[@0,@1]',pairMap:'([path,response])=>@0',
 declare:'let @0;',ignoreFailure:'try{@0}catch{}',anyMatch:'@0.some(@1=>@2)',collect:'[...@0]',
 lifetime:'event.waitUntil((async()=>{@0})());',url:'new URL(@0)',respondWith:'event.respondWith((async()=>{@0})());',
 invokeOne:'@0(@1)',invokeTwo:'@0(@1,@2)',invokeThree:'@0(@1,@2,@3)',fail:'throw Error(@0);',stop:'return;',
 perform:'@0;',persist:'localStorage.setItem(@0,@1);',removeAt:'@0.splice(@1,1);',index:'@0.indexOf(@1)',
 excluding:'@0.filter((_,i)=>i!==@1)',containsUri:'@0.some(entry=>entry.uri===@1)',member:'@0:@1',combine:'@0,@1',object:'{@0}',
 property:'(@0)[@1]',optional:'(@0)?.[@1]',select:'(@0?@1:@2)',otherwise:'(@0||@1)',both:'(@0&&@1)',equal:'(@0===@1)',not:'(!@0)',plus:'(@0+@1)',
 boolean:'Boolean(@0)',string:'String(@0)',signed:'(@0|0)',unsigned:'(@0>>>0)',nullish:'(@0==null)',kind:'(typeof @0)',isArray:'Array.isArray(@0)',
 isBytes:'(@0 instanceof Uint8Array)',number:'Number(@0)',negative:'(@0<0)',includes:'@0.includes(@1)',prefix:'@0.startsWith(@1)',
 text:'String(@0??"")',min:'Math.min(@0,@1)',seconds:'Math.floor(Date.now()/1000)',foldCase:'(@0)?.toLowerCase()',invoke:'@0()',
 resolve:'get(@0)',allocate:'alloc(@0)',parse:'JSON.parse(@0)',canonical:'canonicalJson(@0)',stringify:'JSON.stringify(@0)',keys:'Object.keys(@0)',
 clone:'structuredClone(@0)',encode:'TE.encode(@0)',decode:'TD.decode(@0)',toBase64:'bytesToB64(@0,@1)',fromBase64:'b64ToBytes(@0,@1)',
 digest:'blake3Hex(@0)',bytes:'new Uint8Array(@0)',slice:'@0.slice(@1,@2)',view:'@0.subarray(@1,@2)',split:'@0.split(@1)',
 replace:'@0.replace(@1,@2)',copy:'@0.set(@1,@2);',push:'@0.push(@1);',remove:'delete @0;',attribute:'document.documentElement.setAttribute(@0,@1);',
 assign:'@0=@1;',local:'const @0=@1;',variable:'let @0=@1;',result:'return @0;',sequence:'@0@1',guard:'if(@0){@1}',
 recover:'try{@0}catch{@1}',iterate:'for(const @0 of @1){@2}'
};
const refs='canonJsonStr uorBlake3Hex releaseDigest accountMarker providerName UOR_TE ROLES document window oidcJson r response url cache path files prefix header req hit key caches self Promise fetch Response CACHE_NAME SHELL_URLS NETWORK_FIRST DYNAMIC_PREFIXES publicResponse row control event index remaining location openBrowserUri openPersonalAppStage closeDrawer savePersonalPins renderDrawer el renderDockPinned renderHome renderSettingsFavorites syncMediaSession renderExplorer pushNotification renderMediaStage stepPersonalAppEvent runPrivateRow signAndPublishPersonalDraft dismissScmDraft signAndSubmitDraft displayHandoff signReviewedRow renderStudioFields updateStudioValue unlinkOidcIdentity saveProfileLocal renderProfileFields custodyPutMeta loadExistingCustody revokeSelectedAssistant loadConnectedAgents state input memory buffer count left right leftBytes rightBytes value part parts receiver selection subject publicKey signedIn accountProfile endpoint routeFromHash'.split(' ');
export function driverGroups(source,installed=true){
 const groups=expandDriverGroups(Object.assign({},...source.runtime.services['compiler.driverModule'].output.$let.slice(0,4).map(([,v])=>v.$data)));
 const shared=recoveryBinding(source,installed);
 if(shared)for(const name of ['browserBindings','issuerBindings'])groups[name]=[...groups[name],shared];
 return groups;
}
export function sections(source,drivers){
 const groups=driverGroups(source,!!drivers);
 const extra=Number(!!recoveryBinding(source));
 const active=new Set(Object.values(source.models['/artifacts/console-ui-model.json'].dynamicControls).flatMap(x=>x.steps));
 assert.deepEqual(new Set(groups.rowEffects.map(f=>f.name)),active);
 assert.deepEqual(Object.keys(groups).sort(),['browserBindings','eventInputs','host','issuerBindings','mediaNetwork','rowEffects','stateWrites','worker']);
 const decisions=groups.browserBindings.some(x=>x.name==='prismGroupOf');
 const receipts=groups.browserBindings.some(x=>x.name==='committedPrivatePart');
 if(receipts){
   const tail=(group,n)=>group.slice(-n-extra,group.length-extra);
   assert.deepEqual(tail(groups.browserBindings,8).map(x=>x.name),['committedPrivatePart','confirmedRevision','confirmedHeader','confirmedBytes','privateUpload','privateHeader','handoffIdentity','checkpointSource']);
   assert.deepEqual(tail(groups.issuerBindings,2).map(x=>x.name),['committedPrivatePart','workspaceEnvelope']);
   assert.deepEqual(groups.issuerBindings.at(-2-extra),groups.browserBindings.at(-8-extra));
 }
 const results={};
 for(const [key,list] of Object.entries(groups)){
   assert.equal(list.length,{browserBindings:receipts?25+extra:decisions?17:14,issuerBindings:receipts?11+extra:decisions?9:3,host:31,eventInputs:17,stateWrites:12,rowEffects:38,worker:4,mediaNetwork:1}[key]);
   const seen=new Set();
   results[key]=list.map(({name,arity,rows,effect,output})=>{
     assert.ok(Number.isInteger(arity)&&arity>=0&&arity<=3);
     assert.ok(!seen.has(name)&&/^[a-zA-Z][\w.]*$/.test(name));seen.add(name);
     const terms=[];
     for(const {operation:op,value:raw,operands=[]}of rows){
       const value=op==='decision'&&raw.source==='drawer'?drivers?.drawer:raw;
       const params=operands.map(index=>{
         assert.ok(Number.isInteger(index)&&index>=0&&index<terms.length);
         return terms[index];
       });
       if(op==='literal'){assert.equal(params.length,0);terms.push(canonical(value));}
       else if(op==='receipt'){
         assert.ok(receipts&&key.endsWith('Bindings'));
         assert.equal(params.length,0);assert.equal(rows.length,1);
         assert.ok(Array.isArray(value)&&value.length>0&&value.length<=(name==='recoveredPrivatePart'?27:16));
         const field=k=>{
           assert.match(k,/^[a-zA-Z][a-zA-Z0-9]*$/);
           assert.ok(!['constructor','prototype'].includes(k));
           return '?.['+JSON.stringify(k)+']';
         };
         const termsForRow=value.map(rule=>{
           const lhs='p0'+field(rule.field);
           if(Object.hasOwn(rule,'maximum')){
             assert.equal(name,'recoveredPrivatePart');
             assert.deepEqual(Object.keys(rule).sort(),['field','maximum']);
             assert.ok(['chunkCount','chunkIndex'].includes(rule.field)&&Number.isSafeInteger(rule.maximum));
             return 'Number.isSafeInteger('+lhs+')&&'+lhs+'<='+rule.maximum;
           }
           let rhs;
           if(Object.hasOwn(rule,'record')){
             assert.deepEqual(Object.keys(rule).sort(),['field','key','record']);
             assert.ok(Number.isInteger(rule.record)&&rule.record>=1&&rule.record<arity);
             rhs='p'+rule.record+field(rule.key);
           }else{
             assert.deepEqual(Object.keys(rule).sort(),['field','value']);
             assert.ok(['string','boolean'].includes(typeof rule.value));
             rhs=JSON.stringify(rule.value);
           }
           return lhs+'!=null&&'+lhs+'==='+rhs;
         });
         terms.push('(true&&'+termsForRow.join('&&')+')');
       }
       else if(op==='decision'){
         assert.ok(decisions&&key.endsWith('Bindings'));
         assert.equal(params.length,1);
         if(!value){
           assert.equal(name,'prismGroupOf');
           assert.equal(drivers,undefined);
           terms.push('null');continue;
         }
         assert.deepEqual(Object.keys(value).sort(),['cases','fallback']);
         const scalar=x=>typeof x==='string'||typeof x==='boolean'||Number.isSafeInteger(x);
         assert.ok(scalar(value.fallback)&&value.cases.length<=64);
         const unique=new Set();
         let expression=canonical(value.fallback);
         for(const row of value.cases){
           assert.deepEqual(Object.keys(row).sort(),['match','result']);
           assert.ok(scalar(row.match)&&scalar(row.result)&&typeof row.result===typeof value.fallback);
           assert.ok(!unique.has(row.match));unique.add(row.match);
           expression='('+params[0]+'==='+canonical(row.match)+'?'+canonical(row.result)+':'+expression+')';
         }
         terms.push(expression);
       }
       else if(op==='parameter'){
         assert.ok(Number.isInteger(value)&&value>=0&&value<arity);terms.push('p'+value);
       }else if(op==='reference'){
         const session=value==='drawerRequest'&&key==='stateWrites'&&name==='sessionLocked'&&
          usesDisplaySession(source.runtime.services['compiler.driverModule']);
         assert.ok(session||refs.includes(value));terms.push(value==='memory'?'u8m':value);
       }else{
         assert.ok(Object.hasOwn(words,op),op);
         const form=words[op],inputs=[...form.matchAll(/@(\d)/g)];
         assert.equal(new Set(inputs.map(x=>x[1])).size,params.length,op);
         terms.push(form.replace(/@(\d)/g,(_,index)=>params[index]));
       }
     }
     assert.equal(output,terms.length-1);
     if(key.endsWith('Bindings')){
       assert.match(name,/^[a-zA-Z][a-zA-Z0-9]*$/);
       assert.equal(effect,false);
       return 'function '+name+'('+Array.from({length:arity},(_,n)=>'p'+n).join(',')+'){return '+terms[output]+';}\n';
     }
     if(key==='worker'||key==='mediaNetwork'){
       assert.deepEqual(list.map(x=>x.name),key==='mediaNetwork'?['fetch']:['publicResponse','install','activate','fetch']);
       if(name==='publicResponse')return 'function publicResponse(r){'+terms[output]+'}\n';
       return "self.addEventListener('"+name+"',event=>{"+terms[output]+"});\n";
     }
     if(key==='rowEffects'){
       assert.equal(arity,0);
       return 'case '+JSON.stringify(name)+':{'+terms[output]+'break;}\n';
     }
     const args=Array.from({length:arity},(_,i)=>'p'+i).join(',');
     return JSON.stringify(name)+':('+args+')=>'+(effect?'{':'(')+terms[output]+(effect?'}':')')+',\n';
   }).join('');
   if(key.endsWith('Bindings')){
     const program=parse(results[key],{sourceType:'module',ecmaVersion:'latest'});
     assert.deepEqual(program.body.map(n=>[n.type,n.id?.name,n.params?.length]),list.map(r=>['FunctionDeclaration',r.name,r.arity]));
     continue;
   }
   if(key==='rowEffects'){
     results[key]='function rowEffect(action,row,control,event){switch(action){\n'+results[key]+'default:throw Error("Unknown dynamic action");}}';
     const ast=parse(results[key],{ecmaVersion:'latest'});
     assert.equal(ast.body.length,1);
     const cases=ast.body[0].body.body[0].cases;
     assert.deepEqual(cases.slice(0,-1).map(c=>c.test.value),list.map(x=>x.name));
     assert.equal(cases.at(-1).test,null);
     continue;
   }
   if(key==='mediaNetwork'){
     const {body}=parse(results[key],{ecmaVersion:'latest'});
     assert.equal(body.length,1);assert.equal(body[0].expression.arguments[0].value,'fetch');
     continue;
   }
   if(key==='worker'){
     const ast=parse(results[key],{ecmaVersion:'latest'});
     assert.equal(ast.body.length,4);
     assert.deepEqual(ast.body.slice(1).map(row=>row.expression.arguments[0].value),['install','activate','fetch']);
     continue;
   }
   const syntax=parse('({'+results[key]+'})',{ecmaVersion:'latest'});
   const fields=syntax.body[0].expression.properties;
   assert.equal(fields.length,list.length);
   assert.ok(fields.every((p,i)=>p.key.value===list[i].name&&p.value.type==='ArrowFunctionExpression'&&p.value.params.length===list[i].arity));
 }
 return results;
}
export function driverExamples(source){
 return [...Object.entries(sections(source)),...['','unknown','constructor','toString','__proto__','host.action','eventInputs()','stateWrites\0'].map(s=>[s,''])];
}
export function edgePieces(drivers,runtime,blocks){
 const host=drivers.edgeHost;
 const parts=host[0].split('@prism:host@');
 assert.equal(parts.length,2);
 const result=[['library',parts[0]],['driverModel',blocks.host],['library',parts[1]]];
 for(const [i,k]of ['directory','issuer','interop'].entries()){
   result.push(['policy',JSON.stringify(runtime[k])+(k==='interop'&&runtime.workspaceProtocol?edgeProtocol(runtime):'')]);
   if(k!=='issuer')result.push(['library',host[i+1]]);
   else{
     const fragments=host[i+1].split('@prism:issuerBindings@');
     assert.equal(fragments.length,2);
     result.push(['library',fragments[0]],['driverModel',blocks.issuerBindings]);
     const [projection]=signingParts(runtime,drivers);
     if(projection){
       const [left,right]=fragments[1].split(signingMarker);
       result.push(['library',left],['driverModel',projection],['library',right]);
     }else result.push(['library',fragments[1]]);
   }
 }
 return signedPieces(result,runtime);
}
