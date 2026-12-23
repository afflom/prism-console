// Replace only the fallback program. Keep request routing, publisher
// rendering, the worker model and all other driver bytes unchanged.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
const sha=text=>createHash('sha256').update(text).digest('hex');
export function installRecoveryPage(source,library){
 const parts=library.drivers.edgeHost,signature='function renderBootstrapAnchorHtml(';
 const hits=parts.flatMap((part,i)=>typeof part==='string'&&part.includes(signature)?[i]:[]);
 assert.equal(hits.length,1);
 const [i]=hits,text=parts[i],start=text.indexOf(signature);
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 const original=text.slice(start,end);
 assert.equal(sha(original),'c37d65955e2ccffd6d13a019b02f356ee51d7757e51238d3bba4fc71cec52107');
 const a=original.indexOf('<script>'),b=original.indexOf('</script>',a);
 assert.ok(a>0&&b>a);
 const program=readFileSync(new URL('../src/recovery-page.js',import.meta.url),'utf8')
  .replace(/^ *\/\/.*\n/gm,'').replaceAll(/\n */g,'');
 assert.ok(!program.includes('<'+'/script'));
 const data=String.raw`JSON.stringify([authKeys,ledgerTag,releaseModel.ledger.origin]).replaceAll("<","\\u003c")`;
 const before=original.slice(0,a).replace('const authJson=JSON.stringify(authKeys||[]);','');
 const replacement=before+'<script>"+'+JSON.stringify(program+'(')+'+'+data+'+");'+original.slice(b);
 assert.equal(parseExpressionAt(replacement,0,{ecmaVersion:'latest'}).end,replacement.length);
 parts[i]=text.slice(0,start)+replacement+text.slice(end);
}
