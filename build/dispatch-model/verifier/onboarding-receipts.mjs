import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const onboardingInstallation='1d94e7dd73fe5d830363c4e2663f16ad70982de99c7574344e814f0861cbe97b';
const controllers=new Map([
 [2,'c7451bfd15b0a1a9deff721ed6df3825e812a1389523683bcd6cf1d1805e450c'],
 [6,'20e9a597b83b4bf608dbbbaf4d21f853ee51d22448d1cf75269cb9fc11d5cfae']
]);
export function checkOnboardingInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),lib=structuredClone(oldLibrary);
 for(const [index,sha] of controllers){
   const text=library.drivers.controller[index];
   assert.equal(createHash('sha256').update(text).digest('hex'),sha);
   lib.drivers.controller[index]=text;
 }
 assert.deepEqual(library,lib);
 const fields={
   'onb-tab-1':['accountCreated','Handle'],
   'onb-tab-2':['profileConfigured','Profile','profile'],
   'onb-tab-3':['identitiesLinked','3rd-Party ID','identities'],
   'onb-tab-4':['assistantsConnected','AI Assistant','assistants']
 };
 function visit(node){
   const attrs=node?.attributes;
   if(attrs?.role==='tab'&&Object.hasOwn(fields,attrs.id)){
     const [field,label,skip]=fields[attrs.id];
     attrs['data-progress-field']=field;attrs['data-progress-label']=label;
     if(skip)attrs['data-progress-skip']=skip;
     delete fields[attrs.id];
   }
   node?.children?.forEach(visit);
 }
 expected.models['/artifacts/console-ui-model.json'].document.forEach(visit);
 assert.deepEqual(fields,{});
 expected.library=source.library;assert.deepEqual(source,expected);
}
