// Build one portable publisher module without loading any private installation.
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {join, posix} from 'node:path';
import {build} from 'esbuild';
import assert from 'node:assert/strict';

const [host, panel, output] = process.argv.slice(2);
assert.ok(host && panel && output && process.argv.length === 5, 'usage: node assemble-entry.mjs HOST PANEL NEWFILE');
const digest = b => createHash('sha256').update(b).digest('hex');
const index = readFileSync(join(host, 'SHA256SUMS'));
assert.equal(digest(index), 'bb03d9ccd9b83ca00d4c10a15ab56729e879887ee43da4882c12acc208507aa9');
const source = readFileSync(panel);
assert.equal(digest(source), '7d5204b0def43d8c036a658af63f29a64faf67b27cf96e71c5fcaa08d850ee10');
const modules = new Map([['host/public.mjs',source]]);
const device = Object.create(null);
const loaders = {mjs:'text/javascript',json:'application/json',wasm:'application/wasm'};
for (const line of index.toString().trimEnd().split('\n')) {
  const [sha256, name] = line.split('  ');
  const bytes = readFileSync(join(host, name));
  assert.equal(digest(bytes), sha256, name);
  // The device receives only the verified browser distribution. In particular
  // the installed publisher, resolver and their inputs are never HTTP assets.
  if (['device-host.mjs','review.mjs','issuer-status.mjs','launch.mjs'].includes(name) ||
      name.startsWith('installation/device/')) {
    const media = loaders[name.split('.').at(-1)];
    assert.ok(media);
    device[name] = {sha256,media,content:bytes.toString('base64')};
  } else if (name.endsWith('.mjs')) {
    modules.set('host/'+name, bytes);
  }
}
assert.equal(Object.keys(device).length,17);
modules.set('host/device-files.json', JSON.stringify(device));
for (const name of ['ingress/model.json','host/installed-entry.mjs']) {
  modules.set(name,readFileSync(new URL(name,import.meta.url)));
}
const built = await build({
  entryPoints:['host/installed-entry.mjs'],bundle:true,write:false,platform:'browser',
  target:'es2022',format:'esm',minify:true,legalComments:'none',
  plugins:[{name:'pinned-prism-host',setup(b){
    b.onResolve({filter:/.*/},args=>{
      const path=posix.join(posix.dirname(args.importer),args.path);
      assert.ok(modules.has(path),'unknown import '+path);
      return {path,namespace:'prism'};
    });
    b.onLoad({filter:/.*/,namespace:'prism'},({path})=>({
      contents:modules.get(path),loader:path.endsWith('.json')?'json':'js',
    }));
  }}],
});
assert.equal(built.outputFiles.length,1);
const bytes = built.outputFiles[0].contents;
writeFileSync(output,bytes,{flag:'wx',mode:0o600});
console.log('Prism publisher module', digest(bytes), bytes.byteLength, 'bytes');
