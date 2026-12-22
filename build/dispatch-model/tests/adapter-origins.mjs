import {candidatePath} from './candidate-path.mjs';
import {reviewAdapters} from '../verifier/adapters.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const bundle=JSON.parse(fs.readFileSync(candidatePath('child')));
const report=reviewAdapters(bundle);
const library='/artifacts/prism-runtime-library.json';
for(const edit of [
 a=>a['/manager-app.js'].bodyText+=' ',
 a=>a['/artifacts/edge-translator-shim.js'].bodyText+=' ',
 a=>a['/extra.js']={bodyText:'',contentType:'text/javascript'},
 a=>a['/assets/extra']={bodyText:'',contentType:'application/javascript'},
 a=>{const lib=JSON.parse(a[library].bodyText);lib.drivers.controller[0]+=' ';a[library].bodyText=JSON.stringify(lib)},
 a=>{const lib=JSON.parse(a[library].bodyText);lib.drivers.edgeHost.reverse();a[library].bodyText=JSON.stringify(lib)},
 a=>{const ui=JSON.parse(a['/artifacts/console-ui-model.json'].bodyText);ui.interactions.pop();a['/artifacts/console-ui-model.json'].bodyText=JSON.stringify(ui)},
]){
 const copy=structuredClone(bundle);
 edit(copy.assets);
 assert.throws(()=>reviewAdapters(copy),{code:'ERR_ASSERTION'});
}
for(const [name,entry]of Object.entries(report.scripts))console.log(name,entry.sources,entry.functionOrigins,entry.largest[0]);
fs.writeFileSync(candidatePath('adapter-origins'),JSON.stringify(report,null,2)+'\n');
console.log('Rejected seven changes to the adapter inputs or output inventory.');
