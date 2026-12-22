// Probe the actual mutation calls in a disposable copy of the edge adapter.
// Record attempts even when the request handler catches an exception.
import assert from 'node:assert/strict';
import {parse} from 'acorn';

export function probeEffects(script) {
  const names = new Set([
    'DATA_CACHE.set', 'DATA_CACHE.delete', 'DATA_CACHE.clear',
    'tx.put', 'tx.delete', 'crypto.subtle.sign', 'signDraftContent'
  ]);
  const hits = [];
  const visit = node => {
    if (node.type === 'CallExpression') {
      const {start,end} = node.callee;
      const name = script.slice(start,end);
      if (names.has(name)) hits.push({name,start,end});
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const child of value) if (child?.type) visit(child);
      } else if (value?.type) visit(value);
    }
  };
  visit(parse(script,{sourceType:'module',ecmaVersion:'latest'}));
  assert.deepEqual(new Set(hits.map(h=>h.name)),names,'A write probe no longer matches the adapter');
  for (const {start,end,name} of hits.sort((a,b)=>b.start-a.start)) {
    script = script.slice(0,start) + 'denyWrite.bind(null,' + JSON.stringify(name) + ')' + script.slice(end);
  }
  return script + `
export const writeAttempts=[];
function denyWrite(name) {
  writeAttempts.push(name);
  throw Error('Unexpected write: '+name);
}
export {execEffect};
`;
}
