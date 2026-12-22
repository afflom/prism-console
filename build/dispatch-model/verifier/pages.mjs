// Independent document and navigation reconstruction for approved page edits.
import assert from 'node:assert/strict';
export const pagePins={
 interactions:'9f9e1783fe5aead93a2f45f6e44e06f1f5a9ca9fccf984f03ef6e8ad535411d3',
 editOne:'7b35adddeba6ddb50cfd55d27be36968ad3878a44020ccb60800aa512a2098ef',
 editDecision:'0ec3f682da1c35c12bb4c0069982e09adce74f27d38bd631a09b9c0fa8d397ed',
 route:'011724495acaf2b2edc914c035291ca44fa3048ee48a11f8b3b8f07cf71e4e90'
};
export function replayPageEdits(source,edits){
 const ui=source.models['/artifacts/console-ui-model.json'],nav=ui.configuration.navigation;
 const author=source.graph.authoring;
 const walk=nodes=>nodes.flatMap(n=>typeof n==='object'?[n,...walk(n.children??[])]:[]);
 const element=id=>{
   const hits=walk(ui.document).filter(n=>n.attributes?.id===id);
   assert.equal(hits.length,1,id);return hits[0];
 };
 const name=value=>{assert.equal(typeof value,'string');assert.match(value,/^[A-Za-z]{1,32}$/);
   assert.ok(!['constructor','prototype'].includes(value));};
 for(const edit of edits){
   const {op,control,value}=edit;
   if(op==='definePage'){
     assert.deepEqual(edit,{op,value});name(value);
     assert.ok(!Object.hasOwn(nav.surfaces,value)&&!Object.hasOwn(nav.aliases,value));
     const panel='prism-page-'+value;
     nav.surfaces[value]={panel,actions:[],authored:true};
     element('main-content').children.push({element:'section',attributes:{id:panel,hidden:'','aria-labelledby':panel+'-heading'},
       children:[{element:'h1',attributes:{id:panel+'-heading'},children:[value]},
         {element:'p',attributes:{id:panel+'-body'},children:[]}]});
     for(const [action,label] of [['setPageTitle','heading'],['setPageText','body'],['defineRoute','alias']]){
       const key=action+'/'+value;
       author.forms[key]={type:'text',edit:{op:action,control:value}};
       element('workspace-target').children.push({element:'option',attributes:{value:key},children:[value+' · '+label]});
     }
   }else if(op==='setRoute'){
     assert.deepEqual(edit,{op,control,value});
     assert.equal(typeof value,'string');
     assert.ok(Object.hasOwn(nav.surfaces,value)||(Object.hasOwn(nav.aliases,value)&&Object.hasOwn(nav.surfaces,nav.aliases[value])));
     const events=ui.interactions.filter(x=>x.target===control&&['navigate','leaveDrawer'].includes(x.operation));
     assert.equal(events.length,1);events[0].parameters.route=value;
   }else if(op==='defineRoute'){
     assert.deepEqual(edit,{op,control,value});name(value);
     assert.ok(Object.hasOwn(nav.surfaces,control)&&!Object.hasOwn(nav.surfaces,value)&&!Object.hasOwn(nav.aliases,value));
     nav.aliases[value]=control;
   }else{
     assert.deepEqual(edit,{op,control,value});assert.ok(['setPageText','setPageTitle'].includes(op));
     assert.ok(Object.hasOwn(nav.surfaces,control)&&nav.surfaces[control].authored===true);
     assert.equal(typeof value,'string');assert.ok(value.length&&Buffer.byteLength(value)<=96);
     assert.ok(!Array.from(value).some(ch=>ch==='<'||ch.charCodeAt(0)<32||ch.charCodeAt(0)===127));
     element(nav.surfaces[control].panel+(op==='setPageTitle'?'-heading':'-body')).children=[value];
   }
 }
}
