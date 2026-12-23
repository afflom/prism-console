// Private side of the isolated Testnet run. The translator gets its workspace
// ledger as a service binding on a SQLite file, as in tests/testnet-ledger.mjs.
// The public fixture serves only the signed release records that its resolver
// reads. Any other public request is counted and refused.
import {createHash} from 'node:crypto';
import {capturedPosts} from './fixtures.mjs';
import {fixtureBinding} from './rehearsal-ledger.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex'),rekor='https://rekor.sigstore.dev/api/v1/';
const subjects=post=>JSON.parse(Buffer.from(Buffer.from(post.spec.content.envelope.payload,'base64').toString(),'base64')).subject.map(s=>s.digest.sha256);

export function isolatedLedger(dir,host,ipns,label='release-handoff'){
 const posts=[],counts={probes:0,reads:0,writes:0,responses:0,publicWorkspaceCalls:0},open=[];
 const publicFetch=globalThis.fetch,resolverTags=new Set(['sha256:'+sha(ipns+'#uor-agent-delegations-v1')]);
 let withheld=null,service,ledgerId,keys=[];
 globalThis.fetch=async(url,init={})=>{
   const u=new URL(url);
   if(u.origin==='https://dns.google'){
     const name=u.searchParams.get('name');
     if(name==='_uor.'+host)return Response.json({Answer:[{data:'v=uor1;ipns='+ipns+';auth='+keys.map(k=>'ed25519:'+k).join(',')}]});
     if(name==='_dnslink.'+host)return Response.json({Answer:[]});
   }
   const read=u.href===rekor+'index/retrieve'?resolverTags.has(JSON.parse(init.body).hash):u.href===rekor+'log/entries/retrieve';
   if(read&&init.method==='POST')return publicFetch(url,init);
   counts.publicWorkspaceCalls++;throw Error('Workspace traffic outside the binding: '+u.href);
 };
 return {posts,counts,
   get ledgerId(){return ledgerId},
   trust(...raw){keys=raw},
   // Signed release records for the resolver. The worker cannot write here.
   async publish(url,init){
     await publicFetch(url,init);for(const tag of subjects(capturedPosts.at(-1)))resolverTags.add('sha256:'+tag);
   },
   // Each cold worker opens the database file again.
   bind(directory){
     const {env,close}=fixtureBinding(dir,label,directory,counts);open.push(close);ledgerId=env.PRISM_LEDGER_ID;
     service={async fetch(request){
       const path=new URL(request.url).pathname,sent=path==='/api/v1/log/entries'?await request.clone().json():null;
       const reply=await env.PRISM_WORKSPACE_LEDGER.fetch(request);
       if(sent&&reply.ok)posts.push(sent);
       if(path!=='/api/v1/index/retrieve'||!withheld)return reply;
       let list=await reply.json();
       if(list.includes(withheld.uuid)){list=list.filter(id=>id!==withheld.uuid);if(++withheld.hidden===withheld.reads)withheld=null}
       return Response.json(list,{headers:{'x-prism-ledger':ledgerId}});
     }};
     return {...env,PRISM_WORKSPACE_LEDGER:service};
   },
   delay(uuid,reads=1){return withheld={uuid,reads,hidden:0}},
   // Operator view of the private ledger, for the readback. No worker is used.
   async read(path,body){
     const reply=await service.fetch(new Request('https://ledger.invalid/api/v1/'+path,{method:'POST',headers:{'x-prism-ledger':ledgerId},body:JSON.stringify(body)}));
     return reply.json();
   },
   async entries(tag){
     const entryUUIDs=await this.read('index/retrieve',{hash:'sha256:'+tag});
     return (await this.read('log/entries/retrieve',{entryUUIDs})).flatMap(row=>Object.entries(row).map(([uuid,val])=>({uuid,val})));
   },
   close(){open.forEach(close=>close());globalThis.fetch=publicFetch}};
}
