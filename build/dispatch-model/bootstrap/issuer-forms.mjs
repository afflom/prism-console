// Fix consentDocument and renderConsent markup control attributes to read from
// runtime.issuer.ui on top of installIssuerUi without changing 14b40ff4/5f626c4c.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseExpressionAt} from 'acorn';
import {installIssuerUi} from './issuer-ui.mjs';
import {uiHelpers} from '../verifier/issuer-pages.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');

export function changeIssuerForms(parts){
 const at=parts.flatMap((p,i)=>typeof p==='string'&&p.includes('function consentDocument(')?[i]:[]);
 assert.equal(at.length,1);
 const prior=new Map(uiHelpers);
 function replace(name,edits){
  const text=parts[at[0]],prefix='function '+name+'(',start=text.indexOf(prefix);
  assert.ok(start>=0&&start===text.lastIndexOf(prefix),name);
  const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
  let body=text.slice(start,end);
  assert.equal(sha(body),prior.get(name),name);
  for(const [from,to] of edits){
   assert.equal(body.split(from).length,2,name+': '+from);
   body=body.replace(from,()=>to);
  }
  parts[at[0]]=text.slice(0,start)+body+text.slice(end);
  return sha(body);
 }
 return {
  consentDocument:replace('consentDocument',[
   ['<select name="key"></select>','<select name="\'+issuerText(s.keyField)+\'"></select>'],
   ['<button value="deny">','<button value="\'+issuerText(s.denyValue)+\'">'],
   ['<button id="allow" value="approve" disabled>','<button id="\'+issuerText(s.allowId)+\'" value="\'+issuerText(s.approveValue)+\'" disabled>']
  ]),
  renderConsent:replace('renderConsent',[
   ['<select name="key" id="ksel"></select>','<select name="\'+issuerText(u.keyField)+\'" id="ksel"></select>']
  ])
 };
}

export function installIssuerForms(source,lib,host){
 const finish=installIssuerUi(source,lib,host);
 changeIssuerForms(lib.drivers.edgeHost);
 return finish;
}
