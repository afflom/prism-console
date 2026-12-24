// Construct once from a publisher-selected, authenticated image and its MCP transport.
// Neither value is accepted from the proposal. A successful check is a read-only snapshot.
// Promotion still requires an atomic head comparison in the publisher.
import {createHash} from 'node:crypto';
import {testnetSuite} from './testnet-witness.mjs';

const query='query($ops:JSON!,$r:String){evaluateGraphDelta(operations:$ops,expectedRevision:$r)}';
const empty=rows=>Array.isArray(rows)&&rows.length===0;

export function deliveryParent(call,image){
 const source=JSON.parse(image.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const {workspace}=JSON.parse(image.assets['/mcp-snapshot.json'].bodyText);
 const kernel=createHash('sha256').update(Buffer.from(image.wasmBase64,'base64')).digest('hex');
 if(kernel!==image.manifest.sha256||workspace.version!==source.version||
    workspace.channel!=='stable'||!workspace.uri||!workspace.address||workspace.policyPinMatches!==true)
   throw Error('Invalid publisher parent');
 const {review}=testnetSuite(image);
 async function read(tool,args={}){
   const result=await call(args,tool);
   if(result?.isError!==undefined&&result.isError!==false)return null;
   return result?.structuredContent;
 }
 async function current(revision){
   const head=await read('get_workspace');
   return head?.revision===revision&&head.version===workspace.version&&
     head.channel===workspace.channel&&head.uri===workspace.uri&&head.address===workspace.address&&
     head.activation?.serving?.executable===workspace.address&&head.policyPinMatches===true;
 }
 async function check(revision,operations){
   if(typeof revision!=='string'||!/^[a-f0-9]{64}$/.test(revision)||
      !Array.isArray(operations)||!operations.length||!await current(revision))return false;
   const witness=await read('prism_verify_testnet',{operations});
   if(!review(operations,witness).accepted)return false;
   const result=await read('execute_graphql',{query,variables:{ops:operations,r:revision}});
   const verdict=result?.data?.evaluateGraphDelta;
   return (!result?.errors||empty(result.errors))&&verdict?.type==='uor.graph.delta-verdict.v1'&&
     verdict.headRevision===revision&&verdict.expectedRevision===revision&&
     verdict.kernelSha256===kernel&&verdict.admissible===true&&verdict.simdVerified===true&&
     empty(verdict.contradictions)&&empty(verdict.missingFacetsGraph)&&
     verdict.patternVerdict?.scaleInvariant===true&&verdict.patternVerdict.monotonicImprovement===true&&
     verdict.patternVerdict.antiPatternHits===0;
 }
 return {source,check,current};
}
