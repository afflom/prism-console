// Verify that both published UI projections and the actual renderer agree
// with the platform model. This grants no generic callback classifications.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const sha=value=>createHash('sha256').update(value).digest('hex');
const renderer='76e318f627071c8d98aef22cc69523ba992e011c0a78f2a8b91b0e9645424a1d';
const rules='267390f1be2b4588c618c31ee8729426f7577e53174e6919c7ef6cfee02e1488';
export function verifyPlatformView(bundle,source,tree,text){
 const ui='/artifacts/console-ui-model.json';
 const platform=source.models[ui].configuration?.display?.platform;
 const nodes=tree.body.map(n=>n.declaration??n);
 const start=nodes.find(n=>n.id?.name==='loadPlatformData');
 const end=nodes.find(n=>n.id?.name==='rebuildWorkspace');
 const body=text.slice(start?.start,end?.start);
 if(platform===undefined&&!body.includes('config.display.platform'))return;
 assert.ok(platform&&sha(canonical(platform))===rules,'Unexpected platform rules');
 assert.ok(start&&end&&sha(body)===renderer,'Changed platform renderer');
 assert.deepEqual(JSON.parse(bundle.assets[ui].bodyText).configuration.display.platform,platform,'Changed platform UI');
 const parts=bundle.assets['/index.html'].bodyText.split('<script id="uor-model" type="application/json">');
 assert.equal(parts.length,2,'Missing or repeated platform configuration');
 const config=JSON.parse(parts[1].split('</script>')[0]);
 assert.deepEqual(config.display.platform,platform,'Changed platform document');
}
