import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

// The expected digest must come from outside the installation package.
export function readTestnetOrigin(bytes,expected){
 assert.equal(sha(bytes),expected,'Unreviewed Testnet model');
 const model=JSON.parse(bytes),{origin,peerAudience,client}=model;
 const site=new URL(origin);
 assert.ok(site.protocol==='https:'&&site.origin===origin&&!site.port&&
   !site.hostname.endsWith('.')&&site.hostname!=='prism.uor.foundation','Expected isolated HTTPS origin');
 assert.equal(peerAudience,origin);
 assert.deepEqual(model,{type:'prism.testnet.origin.v1',origin,peerAudience,client});
 assert.ok(typeof client.client_name==='string'&&client.client_name.trim()&&client.client_name.length<=128);
 assert.deepEqual(client,{client_id:origin+'/oauth/client-metadata.json',client_name:client.client_name,
   client_uri:origin,redirect_uris:[origin+'/oauth/callback'],grant_types:['authorization_code','refresh_token'],
   response_types:['code'],token_endpoint_auth_method:'none',scope:'uor:read uor:mutate uor:publish uor:admin'});
 return model;
}
