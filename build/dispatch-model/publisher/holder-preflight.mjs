// Resolve the public target from the current authenticated selection.
// No credentials, profile, private origin or export go to stdout.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readInstallation} from './export-installation.mjs';
import {discoveryForHandoff} from '../verifier/installation-discovery.mjs';

export async function checkHolderRoute(workspace,config,bytes,probe){
 const {pins,installed}=readInstallation(workspace,config);
 const installation=discoveryForHandoff(bytes,installed,config);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pins.imageSha256);
 assert.match(installation.oauthJwksSha256,/^[a-f0-9]{64}$/);
 assert.equal(installation.ledger.ledgerSha256,pins.ledgerSha256);
 assert.equal(installation.origin,pins.origin);
 await probe({origin:pins.origin,candidate:pins.imageSha256,ledger:pins.ledgerSha256,bytes});
 // Refuse a concurrent rotation even if the endpoint returned the old pins.
 const after=readInstallation(workspace,config);
 assert.deepEqual(after.pins,pins);
 assert.deepEqual(after.installed,installed);
}
