// A local MCP client can review a prepared GraphQL reply without evaluating
// any code supplied by the server. The image pin comes from the reviewer.
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {releaseReview} from './release-review.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
export function mcpReleaseReview(imageBytes,approvedSha256){
 if(sha(imageBytes)!==approvedSha256)throw Error('Unrecognized review image.');
 const script=JSON.parse(imageBytes).assets['/manager-app.js'].bodyText;
 const nodes=parse(script,{sourceType:'module',ecmaVersion:'latest'}).body;
 const read=name=>{
   const matches=nodes.filter(n=>n.type==='VariableDeclaration'&&n.declarations[0].id.name===name);
   if(matches.length!==1)throw Error('Missing or ambiguous protocol.');
   const {start,end}=matches[0].declarations[0].init;
   return JSON.parse(script.slice(start,end));
 };
 const gate=releaseReview(read('reviewProtocol'),read('testnetReview'),{
   canonical,sha,bytes:text=>Buffer.from(text),base64:bytes=>bytes.toString('base64'),
   digest:text=>'blake3:'+Buffer.from(blake3(Buffer.from(text))).toString('hex')
 });
 return async ({readIntent,prepared,executeGraphql,sign})=>{
   const current=()=>({...readIntent(),route:'mcp'});
   const snapshot=structuredClone(current());
   const original=structuredClone(prepared);
   const comparison=await gate.compare(original,snapshot);
   // Signing is a distinct operation held by the caller. A new selection
   // invalidates this handle even if the caller keeps the old response.
   let used=false;
   return {comparison,sign:async()=>{
     if(used)throw Error('Review already consumed.');
     used=true;
     return gate.authorize(original,snapshot,async()=>{
       const result=await executeGraphql('{workspace{revision version}}');
       if(result.errors?.length||canonical(prepared)!==canonical(original))throw Error('Preparation changed.');
       return result.data?.workspace;
     },current,pae=>sign(pae,snapshot.signer));
   }};
 };
}
