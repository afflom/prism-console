import {buildLayouts} from './testnet-build.mjs';
import {interfacePins} from './interfaces.mjs';
import {composePins} from './compose.mjs';
import {recoveryPins} from './recovery.mjs';
import {digest} from './lowering.mjs';
import assert from 'node:assert/strict';
// Development pins for the two extended entry points and the two policies.
// They cannot be supplied or replaced in a draft.
export const replaySeed='f98fecc7e369f78de82d56277a9b182efcb02702a403fa1fb20622e00c756d6b';
const instancePins={816:'0b87cb5f6632238ed6baa536b2a79e07fac416fa466b75fc550a1e866d7616af',817:'8035e3fbc29b7ca74c8f530bb233caee9ab181167c82448297ba8035ddebf425'};
const namedRunPins={602:'b94d41f5df70612b19c7b1248221f2d52fd8b61ff737af3f5329879ba5852706',
 629:'d8f0d8d3275a717ec3061955cc3373d935dc8597ce42e254e8dd41f1ff922661'};
export function replayPorts(ports,kernel,rules,recovery=false,compose=false,scoped=false,instances=false,namedRun=false,testnetBuild=false,workspaceLayout){
 for(const [index,name,dependency,original] of [
   [602,'agent.workspace','agent.testRevision','b0cf5ea2a9a68e5be16f844a89d5444d75b0a677bd352913b51038a8733c92ac'],
   [629,'agent.permit','agent.testPermit','34784ac6cffb28eba6f13328163d46e9ce93246fa8b2ad30f7f174e5e2a70ee5'],
   [816,'agent.testRevision',null,'9bae4da5193c42e661c612ca9d1d80e8f619e7af58a4cd082de8215ae3de5adf'],
   [817,'agent.testPermit',null,'e7872e4949ab2c24905f997afa9262e1ed7e55222254d1a61a8e89df6f404c48']
 ]){
   const prior=instances&&instancePins[index]?instancePins[index]:compose&&index===602?(scoped?interfacePins:composePins).workspace:recovery&&dependency?recoveryPins[name]:original;
   const layout=testnetBuild&&index===602?(workspaceLayout??buildLayouts.workspace):(namedRun&&namedRunPins[index])||prior;
   const key='extension:'+name;
   assert.equal(digest(rules[name]),layout);
   if(dependency)ports[key].dependencies.push(dependency);
   else ports[key]={service:name,kinds:'vv',action:'return',dependencies:[],context:[]};
   if(compose&&index===602)ports[key].dependencies.push('compiler.receiptValues');
   if(namedRun&&index===629)ports[key].dependencies.push('agent.namedRunPermit');
   ports[key].layouts=[layout];
   assert.deepEqual(kernel.functions[index],{derive:'projection',type:2,...ports[key]});
 }
}
