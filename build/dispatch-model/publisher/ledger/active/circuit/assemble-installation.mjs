import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chmodSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {buildSync} from 'esbuild';
import {issuerPackage} from '../issuer-package.mjs';

const BUNDLE_PIN='feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb';
const SHIM_PIN='8919b0bbbae929f566d500fa9f062e96c5f77b7685511d1f8df7c364adb640b1';
const sha=b=>createHash('sha256').update(b).digest('hex');

const TRANSLATOR_INDEX=[
  "import release from './release.mjs';",
  "import {createIngress} from './transport.mjs';",
  'export function createPublisher({resolve,bindings,registerCaller}){',
  '  return createIngress({resolve,registerCaller,fallback:request=>release.fetch(request,bindings)});',
  '}',
  '',
].join('\n');

export function assembleInstallation(buildDir,outDir){
  const bundleRaw=readFileSync(join(buildDir,'independent-review','final-bundle.json'));
  if(sha(bundleRaw)!==BUNDLE_PIN)throw new Error('Bundle SHA-256 mismatch');
  const bundle=JSON.parse(bundleRaw.toString('utf8'));
  const shimText=bundle?.assets?.['/artifacts/edge-translator-shim.js']?.bodyText;
  if(typeof shimText!=='string')throw new Error('Missing edge-translator-shim.js bodyText');
  const shimBytes=Buffer.from(shimText,'utf8');
  if(sha(shimBytes)!==SHIM_PIN)throw new Error('Shim SHA-256 mismatch');

  const commissioning=JSON.parse(readFileSync(new URL('./ingress/commissioning.json',import.meta.url),'utf8'));
  if(commissioning.release!==BUNDLE_PIN||commissioning.service!=='oauth.issuer')throw new Error('Issuer model mismatch');
  const deviceFiles=issuerPackage(bundleRaw);

  const built=buildSync({
    entryPoints:[fileURLToPath(new URL('./ingress/receiver-entry.mjs',import.meta.url))],
    bundle:true,
    platform:'browser',
    format:'esm',
    minify:true,
    target:'es2022',
    write:false,
  });
  const receiverBytes=Buffer.from(built.outputFiles[0].contents);

  mkdirSync(outDir,{mode:0o700});
  mkdirSync(join(outDir,'device'),{mode:0o700});
  mkdirSync(join(outDir,'translator'),{mode:0o700});

  const transportPath=resolve(outDir,'translator','transport.mjs');
  const edgeBuild=fileURLToPath(new URL('./edge-build.mjs',import.meta.url));
  const res=spawnSync(process.execPath,[edgeBuild,transportPath,'translator'],{cwd:dirname(edgeBuild),stdio:'pipe'});
  if(res.error)throw res.error;
  if(res.status!==0)throw new Error(res.stderr?.toString('utf8')||`edge-build failed (${res.status})`);
  chmodSync(transportPath,0o600);

  const files=new Map();
  for(const [rel,bytes] of deviceFiles){
    const p=`device/${rel}`;
    files.set(p,Buffer.from(bytes));
  }
  files.set('device/receiver.mjs',receiverBytes);
  files.set('translator/release.mjs',shimBytes);
  files.set('translator/index.mjs',Buffer.from(TRANSLATOR_INDEX,'utf8'));

  for(const [rel,bytes] of files){
    const target=join(outDir,rel);
    mkdirSync(dirname(target),{recursive:true,mode:0o700});
    writeFileSync(target,bytes,{flag:'wx',mode:0o600});
  }
  files.set('translator/transport.mjs',readFileSync(transportPath));

  const sortedPaths=[...files.keys()].sort();
  const manifest={
    type:'uor.prism.issuer-installation.v1',
    publisher:commissioning.publisher,
    origin:commissioning.origin,
    release:{bundleSha256:BUNDLE_PIN,shimSha256:SHIM_PIN},
    service:commissioning.service,
    deviceEntry:'device/receiver.mjs',
    translatorEntry:'translator/index.mjs',
    visibility:'private',
    requiresApproval:true,
    files:sortedPaths.map(path=>({path,sha256:sha(files.get(path))})),
  };
  const manifestBytes=Buffer.from(JSON.stringify(manifest,null,2)+'\n','utf8');
  writeFileSync(join(outDir,'installation.json'),manifestBytes,{flag:'wx',mode:0o600});
  files.set('installation.json',manifestBytes);

  const sums=[...files.keys()].sort().map(path=>`${sha(files.get(path))}  ${path}\n`).join('');
  writeFileSync(join(outDir,'SHA256SUMS'),Buffer.from(sums,'utf8'),{flag:'wx',mode:0o600});
  return sha(manifestBytes);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv.length!==4)throw new Error('Usage: node assemble-installation.mjs BUILD NEW_OUTPUT');
  const manifestSha=assembleInstallation(process.argv[2],process.argv[3]);
  console.log(`${manifestSha}  installation.json`);
}
