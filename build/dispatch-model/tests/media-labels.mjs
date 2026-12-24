// The relabelled build has the same page and program, apart from three texts.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {labels} from '../verifier/browsing.mjs';
const [old,next]=(process.argv.length===4?process.argv.slice(2):['build/shared-plans.json','build/media-labels.json']).map(f=>JSON.parse(readFileSync(f)));
let expected=old.assets['/manager-app.js'].bodyText;
for(const [,before,after] of labels){const parts=expected.split(JSON.stringify(before));assert.equal(parts.length,2,before);expected=parts.join(JSON.stringify(after))}
assert.equal(next.assets['/manager-app.js'].bodyText,expected);
assert.ok(!expected.includes('Verified · {'));
const source=b=>JSON.parse(b.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime,[a,b]=[old,next].map(source);
assert.deepEqual(b.browsing.steps,a.browsing.steps);assert.deepEqual(b.browsing.rules,a.browsing.rules);
console.log('Only',labels.length,'texts differ. The receipt checks before an app is shown are the same.');
