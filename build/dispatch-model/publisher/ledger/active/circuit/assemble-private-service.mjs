// Build the host-side service only. No device identity or assignment is a build input.
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const host = resolve(process.argv[2]);
assert.equal(process.argv.length,3,'Usage: node assemble-private-service.mjs DIRECTORY');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
assert.equal(hash(readFileSync(join(host,'installed-prism.mjs'))),
  '0a0fe9fe4b3865fae6ca1ccfca890d45dafcf1b7ae7fc4367b301f7285f7716c');
const result = await build({
  entryPoints:['host/relay-service.mjs'],bundle:true,platform:'node',format:'esm',
  target:'node22',minify:true,legalComments:'none',write:false,
  banner:{js:"import {createRequire} from 'node:module';const require=createRequire(import.meta.url);"},
  plugins:[{name:'sibling-publisher',setup(b) {
    b.onResolve({filter:/^\.\/installed-prism\.mjs$/},()=>({path:'./installed-prism.mjs',external:true}));
  }}],
});
assert.equal(result.outputFiles.length,1);
const bytes=result.outputFiles[0].contents;
writeFileSync(join(host,'prism-private-service.mjs'),bytes,{flag:'wx',mode:0o600});
console.log(hash(bytes)+'  prism-private-service.mjs');
