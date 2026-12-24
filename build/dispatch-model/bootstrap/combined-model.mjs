import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readTestnetOrigin} from '../verifier/testnet-origin.mjs';
export function combinedModel(path,digest){
 const model=readTestnetOrigin(readFileSync(path),digest);
 assert.equal(model.openid?.jwksPath,'/oauth/identity/jwks.json','Expected bound OpenID issuer');
 return model;
}
