// Mutation check for tests/studio-types.mjs on the rebuilt controller. Each
// mutation alters a copy of the controller text under build/.
//   node tests/studio-types-mutations.mjs   (after tests/studio-types.mjs has rebuilt the bundle)
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const root=process.cwd(),bundleFile='build/studio-types-bundle.json',temp='build/studio-types-mutations';
const manager=JSON.parse(fs.readFileSync(bundleFile)).assets['/manager-app.js'].bodyText;
const mutations=[
 ['M20 allow nested numeric overflow',"typeof item==='number'&&!Number.isFinite(item)","false"],
 ['M1 guard compares only the operation name',"if(!sameRecord(operation,row.operation))throw","if(operation.op!==row.operation.op)throw"],
 ['M2 no refusal of an unsafe integer in the batch',"if(unsafe(list))throw Error('A whole number is too large to edit here without changing it.');",""],
 ['M3 no refusal of an unsafe entered integer',"if(unsafe(next))throw Error('Enter a whole number that fits without rounding.');",""],
 ['M4 write not mirrored into the render snapshot',"parent(row.operation)[last]=structuredClone(next);",""],
 ['M5 blocked path names allowed',"path.some(key=>config.studio.fields.blockedNames.includes(key))","false"],
 ['M6 loose number syntax',"if(!numberSyntax.test(rawStr)|| !Number.isFinite(n))","if(rawStr.trim()===''|| !Number.isFinite(n))"],
 ['M7 null field takes text',"throw Error('This field is null. Change its type in the raw JSON.');","return rawStr;"],
 ['M8 nested types not compared',"if(!sameTypes(origVal,next))throw Error('Keep the type of every existing nested value.');",""],
 ['M9 boolean coerced',"throw Error('Boolean value required (true or false).');","return Boolean(rawStr);"],
 ['M10 only payload fields listed',"if(!studio.exclude.includes(key)&& !blocked.includes(key))visit(opObj[key],[key]);","if(key==='payload')visit(opObj[key],[key]);"],
 ['M11 missing required fields not listed',"fields.push([[key],key===studio.payload?{}:'']);",";"],
 ['M12 nested values not split into leaves',"if(v!==null && typeof v==='object' && Object.keys(v).length){","if(v!==null && typeof v==='object' && false){"],
 ['M13 operation select always replaces the batch',"if((!batch.length&&replace.includes('empty'))||(unedited&&replace.includes('uneditedTemplate'))){","if(true){"],
 ['M14 template handed out without a copy',"const next=structuredClone(template(op));","const next=template(op);"],
 ['M15 field binding loses its path',"field:k,path:fieldPath,original","field:k,original"],
 ['M16 edit after preparation not checked',"if(p.kind==='delta')requireMatch(sameRecord(p.checked.input,get('operations')),'Graph changed. Review it again.');",""],
 ['M18 refused entry puts back the drawn value',"if(Object.hasOwn(record,last))error.message+=","if(Object.hasOwn(record,last)){record[last]=structuredClone(original);input.value=JSON.stringify(list,null,2)}error.message+="],
 ['M19 refusal does not name the kept value',"error.message+=' The list keeps '+JSON.stringify(record[last])+'.';",";"],
 ['M17 edit after review not checked',"requireMatch(checked&&checked.signer===key&&sameRecord(checked.input,values.operations),'Graph review required.');","requireMatch(checked&&checked.signer===key,'Graph review required.');"],
];
fs.mkdirSync(temp,{recursive:true});
function run(name,before,after){
 let text=manager;
 if(before){
   if(text.split(before).length!==2)return [null,'anchor not found exactly once'];
   text=text.replace(before,()=>after);
 }
 const file=path.join(temp,name.split(' ')[0]+'.js');
 fs.writeFileSync(file,text);
 const r=spawnSync(process.execPath,['--max-old-space-size=1900','tests/studio-types.mjs','--bundle',bundleFile,'--controller',file],{cwd:root,encoding:'utf8'});
 const line=(r.stderr||'').split('\n').find(l=>/Error/.test(l))||'';
 return [r.status,line.trim().slice(0,120)];
}
if(process.argv.includes('--anchors')){
 for(const [name,before] of mutations)console.log(manager.split(before).length-1,name);
 process.exit(0);
}
const [base,why]=run('BASE');
console.log('BASE unmutated exit',base,why);
let killed=0;
for(const [name,before,after] of mutations){
 const [status,line]=run(name,before,after);
 if(status!==0&&status!==null)killed++;
 console.log(status===null?'NO ANCHOR':status!==0?'killed  ':'SURVIVED',name,'|',line);
}
console.log(killed,'of',mutations.length,'mutations killed; baseline',base===0?'passes':'FAILS');
process.exit(base===0&&killed===mutations.length?0:1);
