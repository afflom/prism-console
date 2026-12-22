import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';

// All expected decisions are over synthetic records, independent of the seed.
export function layoutExamples(){
 const def={output:{'10':'a','2':'b',names:['Å','Δ']},inputs:['x'],action:'return'};
 const hex=value=>Buffer.from(blake3(Buffer.from(canonical(value)))).toString('hex');
 const good=hex(def),other=hex({...def,output:false});
 const port=(service,layouts=[good])=>({derive:'projection',kinds:'v',action:'return',service,layouts});
 const rows=[];
 const test=(functions,services,want)=>rows.push([[{imports:[[]],functions},services],want]);
 const ok={rule:[1,1,false,false,false]},deny='UNREVIEWED_COMPILER_LAYOUT';
 test([port('rule')],{rule:{action:'return',inputs:def.inputs,output:def.output}},ok);
 test([port('rule',[other,good])],{rule:def},ok);
 test([port('rule',[good,other])],{rule:{...def,output:false}},ok);
 test([port('rule',[other])],{rule:def},deny);
 test([port('rule',[])],{rule:def},deny);
 test([port('rule',good)],{rule:def},deny);
 test([port('rule',{0:good})],{rule:def},deny);
 test([port('rule')],{rule:{...def,extra:true}},deny);
 test([port('rule')],{rule:{...def,output:{...def.output,names:['Δ','Å']}}},deny);
 test([port('rule')],{},'INVALID_SERVICE_BINDING');
 test([port('rule')],{rule:{},unused:def},'RUNTIME_SERVICE_COUNT');
 test([{derive:'span',layouts:[]},port('rule')],{rule:def},{rule:[2,1,false,false,false]});
 const groups={DRAFT:['draft.entry','draft.anchor','draft.seal','draft.write'],GRANT:['capability.verify','capability.covers','capability.allowsUri'],
  PROFILE:['delegation.verify','account.links','account.handle','syntax.handleCharacters'],COMPILER:['compiler.projectionBindings','compiler.serviceLine','draft.open','capability.extra']};
 for(const [kind,names] of Object.entries(groups))for(const name of names)
   test([port(name)],{[name]:{...def,output:true}},'UNREVIEWED_'+kind+'_LAYOUT');
 const map={'draft.entry':{},'capability.covers':{},rule:def};
 test([port('rule'),port('capability.covers'),port('draft.entry')],map,'UNREVIEWED_GRANT_LAYOUT');
 test([port('draft.entry'),port('rule'),port('capability.covers')],map,'UNREVIEWED_DRAFT_LAYOUT');
 return rows;
}
