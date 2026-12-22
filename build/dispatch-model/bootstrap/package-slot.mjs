// Package only the requested installation inputs. Credentials and mutable
// state must be supplied separately by the operator.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {installationRequest} from '../verifier/publisher-installation.mjs';
import {recoverParent} from '../verifier/publisher-parent.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const out=process.argv[2];
assert.ok(out,'Supply a new output directory');
const bytes=readFileSync('build/publisher-testnet.json');
const request=Buffer.from(canonical(installationRequest(bytes)));
assert.equal(sha(request),'5ef3fdc3482310ce72baffc33553a024fbc500eaee122d45a3c46eea77116594');
const files={
 'publisher-testnet.json':bytes,'publisher-installation-request.json':request,
 'storage.mjs':readFileSync('publisher/storage.mjs'),'slot.mjs':readFileSync('publisher/slot.mjs'),
 'recovery-1.51.0.json':recoverParent()
};
mkdirSync(out,{mode:0o700});
const hashes=[];
for(const [name,data] of Object.entries(files)){
 writeFileSync(join(out,name),data,{flag:'wx',mode:0o600});
 hashes.push(sha(data)+'  '+name);
}
const manifest=hashes.join('\n')+'\n';
writeFileSync(join(out,'SHA256SUMS'),manifest,{flag:'wx',mode:0o600});
console.log(sha(manifest));
