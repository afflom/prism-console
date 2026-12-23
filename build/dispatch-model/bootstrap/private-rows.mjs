import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {dispatchedHelpers,privateRowReview} from '../verifier/interaction-rules.mjs';
import {canonical} from '../verifier/canonical.mjs';

export const privateRows=()=>JSON.parse(readFileSync(new URL('../models/private-rows.json',import.meta.url)));
const sha=text=>createHash('sha256').update(text).digest('hex');
export function changePrivateRows(parts,next,host){
 next.rows=privateRows();
 const pins={rules:sha(canonical(next)),compiled:host.blake3Hex(Buffer.from(canonical(next))),helpers:[]};
 function replace(name,edits){
  const prefix='async function '+name+'(',at=parts.findIndex(s=>typeof s==='string'&&s.includes(prefix));
  assert.ok(at>=0);
  const text=parts[at],start=text.indexOf(prefix);
  assert.equal(text.lastIndexOf(prefix),start);
  const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
  let body=text.slice(start,end);
  assert.equal(sha(body),new Map(dispatchedHelpers).get(name));
  for(const [from,to] of edits){
   assert.equal(body.split(from).length,2,from);
   body=body.replace(from,()=>to);
  }
  parts[at]=text.slice(0,start)+body+text.slice(end);
  function visit(n){
   if(!n||typeof n!=='object')return;
   if(['FunctionExpression','ArrowFunctionExpression'].includes(n.type))pins.helpers.push(sha(body.slice(n.start,n.end)));
   Object.values(n).forEach(visit);
  }
  visit(parseExpressionAt(body,0,{ecmaVersion:'latest'}));
 }
 // Authentication and key derivation remain mandatory. Only the checked
 // request shape, result fields and labels vary with the protocol.
 replace('runPrivateRow',[
  ["{if(a)a.textContent=flowText('running',","{const p=flowRules.rows.run;if(a)a.textContent=flowText(p.start,"],
  ["mcpCall('tools/call',","mcpCall(p.method,"],['arguments:{uri}','arguments:{[p.address]:uri}'],
  ["'x-uor-draft-key':key","[p.header]:key"],['b?.structuredContent','b?.[p.body]'],
  ['c?.executionResult','c?.[p.result]'],['d?.nextStateName??d?.nextState','d?.[p.state]??d?.[p.fallback]'],
  ['b?.isError||c?.isError','b?.[p.failure]||c?.[p.failure]'],["flowText('ran',","flowText(p.done,"]
 ]);
 replace('revokeSelectedAssistant',[
  ['const p=await signPaeB64','const signatureBase64=await signPaeB64'],['signatureBase64:p,publicKeyRaw:f','signatureBase64,publicKeyRaw:f'],
  ['const c=b.agentAlias,l=b.agentPublicKeyRaw','const p=flowRules.rows.assistant,c=b[p.alias],l=b[p.key]'],
  ['b.source===d.source','b[p.origin]===d.source'],
  ['state.userAccount?.agents','state[p.account]?.[p.list]'],
  ['state.userAccount.agents:state.userAgentsList','state[p.account][p.list]:state[p.fallback]'],
  ['x.agentAlias===c&&x.agentPublicKeyRaw===l','x[p.alias]===c&&x[p.key]===l'],
  ['{agents:j.map','{[p.list]:j.map'],['{...x,revoked:true}','{...x,...p.patch}'],
  ['n.account?.agents?.some','n[p.confirmation]?.[p.list]?.some'],['x.revoked===true','x[p.flag]===p.patch[p.flag]'],
  ['b.delegatorUri','b[p.delegator]'],["replace('uor://','').split('/')","replace(p.scheme,'').split(p.separator)"],
  ['statement:r?.predicate','statement:r?.[p.predicate]'],
  ["pushNotification('account',flowText('revoked',","pushNotification(p.topic,flowText(p.notice,"]
 ]);
 assert.deepEqual(pins,privateRowReview);
}
