import {readPrivatePart} from './private-part-read.mjs';
import assert from 'node:assert/strict';
const receipt=/^[a-f0-9]{64,128}$/;
const contentType='application/json';
const pathFor=key=>({visibility:'private',contentType,...key});
export async function putPrivatePart(call,key,bytes){
 const stored=await call(pathFor({...key,action:'put_artifact',contentBase64:bytes.toString('base64')}));
 assert.deepEqual([stored.stored,stored.sealed,stored.durable,stored.visibility],[true,true,true,'private']);
 assert.match(stored.rekorUuid,receipt);
 return stored.rekorUuid;
}
export async function getPrivatePart(call,key,limit){
 return Buffer.from(await readPrivatePart(call,key,limit));
}
