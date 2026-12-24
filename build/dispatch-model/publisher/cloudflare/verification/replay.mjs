import {replayAdmission} from './admission.mjs'
import {Miniflare} from 'miniflare'
import fs from 'node:fs'
import c from 'node:crypto'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
assert.ok(process.argv.length===3 && ['--external','--resident'].includes(process.argv[2]),
  'Choose --external or --resident');
const read=(f)=>fs.readFileSync(f,'utf8')
const client=JSON.parse(read('oauth-client-test.json'))
const origin='https://prism.uor.foundation',client_id=client.client_id,redirect_uri=client.redirect_uris[0],resource=origin+'/mcp'
const verifier=c.randomBytes(45).toString('base64url'),code_challenge=c.createHash('sha256').update(verifier).digest('base64url')
const scope='uor:read uor:mutate uor:publish uor:admin'
const start='/oauth/authorize?'+new URLSearchParams({client_id,redirect_uri,resource,scope,response_type:'code',code_challenge,code_challenge_method:'S256',state:c.randomBytes(24).toString('hex'),ui_locales:'en-US'})
const {privateKey,publicKey}=c.generateKeyPairSync('ed25519'),publicKeyRaw=publicKey.export({format:'jwk'}).x
const publisher='uor://uor.foundation'
const dir={type:'prism.publisher.directory.v1',publisher,issuedCertificates:[{certificate:{issuer:publisher,revoked:false,role:'contributor',subject:'uor://check-only',publicKey:{raw:publicKeyRaw}}}]}
const source=read('../worker/shim52.mjs');assert.equal(c.createHash('sha256').update(source).digest('hex'),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e')
const rawRows=read('public-log.json');assert.equal(c.createHash('sha256').update(rawRows).digest('hex'),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
const tagMap=new Map(),rows=JSON.parse(rawRows);
// Simulate DNS for this pinned historical release only. No real directory or private key.
const sig=JSON.parse(Buffer.from(Object.values(rows)[0].body,'base64')).spec.content.envelope.signatures[0];
const txt='v=uor1; auth=ed25519:'+c.createPublicKey(Buffer.from(sig.publicKey,'base64')).export({format:'jwk'}).x;
for(const [id,row] of Object.entries(rows)){for(const sub of JSON.parse(Buffer.from(row.attestation.data,'base64')).subject)tagMap.set(sub.digest.sha256,[id])}
const outboundService=async r=>{
 const u=new URL(r.url),p=u.pathname;
 if(r.url===client_id)return Response.json(client);
 if(u.hostname==='dns.google'||u.hostname==='cloudflare-dns.com')return Response.json({Answer:u.searchParams.get('name')==='_uor.prism.uor.foundation'?[{data:txt}]:[]});
 if(u.hostname==='rekor.sigstore.dev'&&r.method==='POST'){
 const a=await r.json();
 if(p==='/api/v1/index/retrieve')return Response.json(tagMap.get(a.hash.slice(7))||[]);
 if(p==='/api/v1/log/entries/retrieve')return Response.json(a.entryUUIDs.map(id=>({[id]:rows[id]})));
 }
 if(u.hostname!=='delegated-ipfs.dev') throw Error('Unsupported fixture host');return new Response(null,{status:404});
}
const resident=process.argv.includes('--resident');
const config={compatibilityDate:'2025-06-01',modules:[{type:'ESModule',path:'worker.mjs',contents:read('../worker/worker.mjs')},{type:'ESModule',path:'shim52.mjs',contents:source}],
 bindings:{PRISM_DIRECTORY:JSON.stringify(dir)},durableObjects:{PRISM_OAUTH_GRANTS:{className:'PrismOAuthGrants',useSQLite:true}},durableObjectsPersist:fs.mkdtempSync('./fixture-'),
 outboundService}
if(resident)config.bindings={};
let mf=new Miniflare(config);
const use=async bindings=>{await mf.dispose(); config.bindings=bindings;mf=new Miniflare(config)};
const seed={...dir,issuedCertificates:[{certificate:{...dir.issuedCertificates[0].certificate,role:'maintainer'}}]};
const proof=Buffer.from(JSON.stringify({aud:resource,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer uor1.'+proof+'.'+c.sign(null,Buffer.from('uor1.'+proof),privateKey).toString('base64url');
const lookup=()=>req('/graphql',JSON.stringify({query:'{ whoAmI }'}),{'content-type':'application/json',authorization});
const req=async(path,body,headers={})=>{const r=await mf.dispatchFetch(origin+path,{method:body?'POST':'GET',headers:{accept:'text/html',...headers},body});let text=await r.text(),s;try{s=JSON.parse(text)}catch{}return {status:r.status,s,text,headers:r.headers}}
try {
if(!resident)await replayAdmission(req);
if(resident){
 const down=await req(start);
 assert.equal(down.status,503);assert.match(down.text,/directory is unavailable/);
 assert.equal((await req('/graphql/')).status,503);
 assert.equal((await req('/?candidate=unauthorized')).status,503);
 assert.equal((await req('/genesis-header.json')).status,200);
 assert.equal((await req('/?bootstrap=1')).status,200);
 assert.equal((await lookup()).s.error,'PUBLISHER_DIRECTORY_UNAVAILABLE');
 await use({PRISM_DIRECTORY_SEED:'invalid'});
 assert.equal((await lookup()).status,503);
 await use({PRISM_DIRECTORY_SEED:JSON.stringify(dir)});
 assert.equal((await lookup()).status,503);
 await use({PRISM_DIRECTORY_SEED:JSON.stringify(seed)});
 const initial=await lookup();assert.equal(initial.s?.data?.whoAmI?.isMaintainer,true);
 const reordered={issuedCertificates:seed.issuedCertificates,publisher:seed.publisher,type:seed.type};
 await use({PRISM_DIRECTORY_SEED:JSON.stringify(reordered)});
 assert.equal((await lookup()).s?.data?.whoAmI?.isMaintainer,true);
 console.log('Canonical replay and routing verified. Public assets and bootstrap work during outage.');
 await use({});
 assert.equal((await lookup()).s?.data?.whoAmI?.uri,'uor://check-only');
 await use({PRISM_DIRECTORY_SEED:JSON.stringify(dir)});
 assert.equal((await lookup()).status,503);
 await use({});
 assert.equal((await lookup()).s?.data?.whoAmI?.isMaintainer,true);
 const workspace=await req('/mcp',JSON.stringify({jsonrpc:'2.0',method:'tools/call',params:{name:'get_workspace',arguments:{}},id:7}),{'content-type':'application/json',accept:'application/json'});
 assert.equal(workspace.s.result.structuredContent.version,'1.52.0');
 assert.equal(JSON.stringify(workspace.s).includes(publicKeyRaw),false);
 console.log('1.52.0 anonymous workspace accessible. No test public key exposed.');
 console.log('Missing, malformed and non-steward seeds refused. First import persisted. Replacement refused.');
}
const page=await req(start);console.log('consent response',page.status,page.text.length);assert.equal(page.status,200);assert.match(page.text,/Authorize access/i);assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/)
assert.equal((await req(start.replace(encodeURIComponent(redirect_uri),encodeURIComponent('https://example.org/bad')))).status,400)
const iat=Math.floor(Date.now()/1000)
const payload=Buffer.from(JSON.stringify({client_id,redirect_uri,scope,publicKeyRaw,sub:'uor://check-only',iat,exp:iat+86400,refresh_exp:iat+2592000,jti:c.randomBytes(16).toString('hex'),aud:resource,pkce_s256:code_challenge})).toString('base64url')
const code='uor_code1.'+payload+'.'+c.sign(null,Buffer.from('uor1.'+payload),privateKey).toString('base64url')
const redeem=()=>req('/oauth/token',new URLSearchParams({client_id,resource,redirect_uri,grant_type:'authorization_code',code,code_verifier:verifier}).toString(),{'content-type':'application/x-www-form-urlencoded',accept:'application/json'})
const result=await redeem();console.log('redeem',result.status);assert.equal(result.status,200);
await mf.dispose();mf=new Miniflare(config);
assert.equal((await redeem()).status,400);console.log('replay after restart refused')
const identity=async token=>req('/mcp',JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'who_am_i',arguments:{}}}),{'content-type':'application/json',accept:'application/json',authorization:'Bearer '+token})
const id=await identity(result.s.access_token);console.log('identity',id.status,id.s?.result?.structuredContent?.authenticated);assert.equal(id.s?.result?.structuredContent?.uri,'uor://check-only')
const refresh=()=>req('/oauth/token',new URLSearchParams({resource,client_id,grant_type:'refresh_token',refresh_token:result.s.refresh_token}).toString(),{'content-type':'application/x-www-form-urlencoded',accept:'application/json'})
const outcomes=await Promise.all([refresh(),refresh()]);assert.deepEqual(outcomes.map(x=>x.status).sort(),[200,400]);console.log('concurrent refresh single winner')
assert.equal((await identity(result.s.access_token)).status,401);assert.equal((await identity(outcomes.find(x=>x.status===200).s.access_token)).s?.result?.structuredContent?.authenticated,true);console.log('rotation verified')
if(resident){
 const revoked=structuredClone(seed);revoked.issuedCertificates[0].certificate.revoked=true;
 await use({PRISM_DIRECTORY:JSON.stringify(revoked)});
 const after=await lookup();assert.equal(after.status,200);assert.equal(after.s.data.whoAmI.isMaintainer,false);
 const revokedSession=await identity(outcomes.find(x=>x.status===200).s.access_token);
 assert.equal(revokedSession.s?.result?.structuredContent?.isMaintainer,false);
 await use({});
 assert.equal((await lookup()).status,503);
 await use({PRISM_DIRECTORY_SEED:JSON.stringify(seed)});
 assert.equal((await lookup()).status,503);
 console.log('Explicit directory revocation persists without stale fallback.');
}
}finally{await mf.dispose();fs.rmSync(config.durableObjectsPersist,{recursive:true})}
