// Unbound #8 candidates only. Never take arbitrary image paths or caller-supplied digests.
import {reviewPins} from './measurement-images.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const pins=new Map([
 ['declared-runtime',reviewPins['declared-runtime']],
 ['self-test','9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f'],
 ['reader-signing','d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0'],
 ['enrollment','3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1'],
 ['shared-enrollment','5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2'],
 ['proposal-decisions','1d51b81abee018b73ca523c9349da9f8d6bd33e0348a0714bba1092e85d16a73'],
 ['proposal-editor','307a71f295261fa8313e343c18b73d9b1b27f254f4d1155d6f7e27ebc728be73']
]);
export function boundaryImage(){
 const flag=process.argv[2]??'--reader-signing';
 assert.equal(process.argv.length,process.argv[2]===undefined?2:3);
 const name=flag.slice(2);
 assert.ok(flag.startsWith('--')&&pins.has(name),'Unknown boundary fixture');
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pins.get(name));
 return raw;
}
