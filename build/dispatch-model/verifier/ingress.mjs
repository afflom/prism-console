import assert from 'node:assert/strict';
import {stable} from './modeled-origin.mjs';
const url='https://example.org/client.json',secret='v'.repeat(43);
const ping={method:'POST',pathname:'/mcp',bodyText:JSON.stringify({jsonrpc:'2.0',id:11,method:'ping'})};
const pass=r=>assert.deepEqual(JSON.parse(r.body),{jsonrpc:'2.0',id:11,result:{}});
const b64=s=>Buffer.from(s).toString('base64url');
const access=raw=>({...ping,headers:{authorization:'Bearer '+raw}});
const status=n=>r=>assert.equal(r.status,n);
const error=(code,expected=400)=>r=>{assert.equal(r.status,expected);assert.equal(JSON.parse(r.body).error,code)};
const failure=message=>r=>{assert.equal(r.status,401);assert.equal(JSON.parse(r.body).error.message,message)};
const effect=(op,mode,check=()=>{})=>(r,s)=>{assert.equal(r.op,op);assert.equal(s.mode,mode);check(r,s)};
const client=mode=>effect('fetch',mode,(r,s)=>{assert.equal(r.url,url);assert.equal(r.method,'GET')});
const verify=effect('batch',9,(r,s)=>{
 assert.equal(r.ops.length,3);assert.deepEqual(r.ops[0],{op:'sha256',text:secret});assert.equal(r.ops[1].op,'ed25519_verify');
 assert.equal(r.ops[1].text,'uor1.'+b64(JSON.stringify(s.claims)));assert.equal(r.ops[1].signatureBase64,'signature');
 assert.equal(s.proof,secret);assert.equal(r.ops[2].path,'/proposals.json');
});
const provider=(url,header)=>effect('batch',23,(r,s)=>{assert.equal(r.ops[0].url,url);assert.equal(r.ops[0].headers?.authorization,header);assert.equal(s.id,11)});
// An installation at a reviewed origin serves its own resource and no other.
export function examples(origin=stable){
 const resource=origin+'/mcp';
 const auth={response_type:'code',client_id:url,resource,code_challenge_method:'S256',code_challenge:secret,redirect_uri:'https://example.org/callback'};
 const refresh={grant_type:'refresh_token',refresh_token:'uor_rt1.'+secret,resource,client_id:url};
 const grant={grant_type:'authorization_code',code:'uor_code1.'+secret,redirect_uri:auth.redirect_uri,code_verifier:secret,resource,client_id:url};
 const claims={pkce_s256:'challenge',publicKeyRaw:'raw',aud:resource,exp:2000000000};
 const token=(value=claims,proof=secret)=>'uor1.'+b64(JSON.stringify(value))+'.signature.'+b64(proof);
 const rows=[];
 const add=(name,args,test)=>rows.push({name:'ingress.'+name,args,test,context:{ingressFixture:true}});
 const send=(req,test)=>add('request',[req],test);
 for(const pathname of ['/mcp','/graphql','/api/graphql','/oauth/token','/.well-known/jwks.json'])send({method:'OPTIONS',pathname},(r,s)=>{
   assert.equal(r.status,204);assert.equal(s.mode,0);assert.equal(s.id,null);assert.equal(s.chunk,-1);assert.equal(s.verified,0);assert.equal(s.claims,null);assert.equal(s.draftKey,null);
   assert.ok(r.headers['access-control-allow-headers'].includes('x-uor-capability'));
 });
 for(const [kind,paths] of [[1,['/.well-known/oauth-authorization-server','/oauth-authorization-server.json']],[2,['/.well-known/openid-configuration']],
  [3,['/.well-known/oauth-protected-resource','/.well-known/oauth-protected-resource/mcp','/oauth-protected-resource.json']],[4,['/oauth/client-metadata.json']],[5,['/.well-known/jwks.json']]])
  for(const pathname of paths)send({method:'GET',pathname},effect('fetch_cid',27,(r,s)=>{assert.equal(s.kind,kind);assert.equal(r.path,'/artifacts/oauth-protocol-model.json')}));
 send({method:'GET',pathname:'/mcp-snapshot.json'},effect('fetch_cid',22,r=>assert.equal(r.path,'/mcp-snapshot.json')));
 send({method:'GET',pathname:'/proposals.json'},error('unauthorized',401));
 send({method:'GET',pathname:'/media/'},effect('fetch_cid',32,(r,s)=>{assert.equal(s.uri,'prism-shell');assert.equal(s.accept,'application/uor-holo+json')}));
 send({method:'GET',pathname:'/media/test',search:'?accept=text/plain&receiptTag=other',headers:{accept:'text/html','x-uor-emission-tag':'preferred'}},
  effect('fetch_cid',32,(r,s)=>{assert.equal(s.uri,'test');assert.equal(s.accept,'text/plain');assert.equal(s.tag,'preferred')}));
 for(const method of ['POST','GET'])send({method,pathname:'/oauth/register'},error('unsupported_client_registration',410));
 const authorization=query=>({method:'GET',pathname:'/oauth/authorize',search:'?'+new URLSearchParams(query)});
 add('authorize',[authorization(auth)],client(6));add('client',[auth,false],client(6));add('client',[grant,true],client(7));
 send({method:'POST',pathname:'/oauth/authorize',bodyText:new URLSearchParams(auth).toString()},client(6));
 for(const [change,code]of [[{response_type:'token'},'unsupported_response_type'],[{code_challenge:'x'},'invalid_request'],[{code_challenge_method:'plain'},'invalid_request'],
   [{redirect_uri:''},'invalid_request'],[{resource:'https://example.org'},'invalid_target'],[{client_id:'http://example.org/a'},'invalid_client'],[{client_id:'https://127.0.0.1/a'},'invalid_client']])
   send(authorization({...auth,...change}),error(code));
 const exchange=params=>({method:'POST',pathname:'/oauth/token',headers:{'content-type':'application/json'},bodyText:JSON.stringify(params)});
 add('exchange',[exchange(refresh)],client(7));
 for(const value of [refresh,grant]){
  send(exchange(value),client(7));send({method:'POST',pathname:'/oauth/token',bodyText:new URLSearchParams(value).toString()},client(7));
  send(exchange({...value,resource:'wrong'}),error('invalid_target'));
 }
 send(exchange({}),error('unsupported_grant_type'));send(exchange({...refresh,refresh_token:'short'}),error('invalid_grant'));
 for(const n of [0,42,129])send(exchange({...grant,code_verifier:'x'.repeat(n)}),error('invalid_request'));
 for(const method of ['GET','DELETE'])send({method,pathname:'/mcp'},r=>{assert.equal(r.status,405);assert.equal(r.headers.allow,'POST, OPTIONS')});
 send({...ping,bodyText:'{'},status(400));add('mcp',[ping],pass);send(ping,pass);
 add('graph',[{method:'POST',pathname:'/graphql',bodyText:'[]'}],r=>assert.equal(JSON.parse(r.body).errors[0].message,'INVALID_GRAPHQL_REQUEST_BODY'));
 send({method:'POST',pathname:'/api/graphql',bodyText:'{'},status(200));
 send(access('eyJabc'),provider('https://oauth2.googleapis.com/tokeninfo?id_token=eyJabc',undefined));
 send(access('ya29.abc'),provider('https://openidconnect.googleapis.com/v1/userinfo','Bearer ya29.abc'));
 add('bearer',[token(),ping],verify);send(access(token()),verify);send(access(token({...claims,exp:1,refresh_exp:2000000000})),verify);
 send(access('uor1.'+b64('{}')+'.s'),pass);
 for(const [raw,msg]of [['uor1.bad.s','Invalid bearer claims'],[token()+'.extra','Malformed PKCE bearer token'],[token(claims,'short'),'PKCE-bound token missing verifier proof'],
  [token({...claims,aud:'wrong'}),'Token audience does not match MCP resource'],[token({...claims,exp:10}),'Bearer token expired'],[token({...claims,publicKeyRaw:''}),'Bearer token missing publicKeyRaw']])
  send(access(raw),failure(msg));
 if(origin!==stable){
   const resource=stable+'/mcp';
   send(authorization({...auth,resource}),error('invalid_target'));
   for(const value of [refresh,grant])send(exchange({...value,resource}),error('invalid_target'));
   send(access(token({...claims,aud:resource})),failure('Token audience does not match MCP resource'));
 }
 return rows;
}
export const services=[...new Set(examples().map(x=>x.name))];
export function seed(memory,store){
 const d=new DataView(memory.buffer);
 for(const off of [1462484,1462232,1462280])d.setInt32(off,store('previous'),true);
 d.setInt32(1134476,17,true);d.setUint8(1462288,1);
}
export function readIngress(memory,get){
 const d=new DataView(memory.buffer),word=a=>d.getInt32(a,true),read=a=>get(word(a));
 return {mode:word(1462436),kind:word(1462424),id:read(1462484),claims:read(1462232),proof:read(1462296),verified:d.getUint8(1462288),draftKey:read(1462280),chunk:word(1134476),uri:read(1462272),accept:read(1462416),tag:read(1462384)};
}
export function inspectIngress(memory,store,get,lookup,origin){
 const segment=new Uint8Array(memory.buffer,1462160,360),prior=segment.slice(),d=new DataView(memory.buffer),chunk=d.getInt32(1134476,true);
 let n=0;
 try{
  for(const {args,name,test} of examples(origin)){
   segment.fill(0);if(name==='ingress.request')seed(memory,store);
   const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(x=>store(x))));
   try{test(output,readIngress(memory,get));assert.deepEqual(inputs,args)}
   catch(e){assert.fail(name+' observation '+n+' '+e.message.slice(0,240))}
   n++;
  }
 }finally{segment.set(prior);d.setInt32(1134476,chunk,true)}
 return n;
}
