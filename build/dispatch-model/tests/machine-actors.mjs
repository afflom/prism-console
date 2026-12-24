import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {checkMachineActors} from '../publisher/operator-machine.mjs';
const key=()=>generateKeyPairSync('ed25519').publicKey.export({format:'jwk'});
const publisher='uor://uor.foundation',authorizationKey=key();
const actors=['uor://afflom/agents/antigravity','uor://afflom','uor://bob'].map((subject,i)=>({
 subject,role:i===2?'contributor':'maintainer',publicKey:{raw:key().x},revoked:false,issuer:publisher
}));
const check=rows=>checkMachineActors({publisher,issuedCertificates:rows.map(certificate=>({certificate}))},authorizationKey);
assert.equal(check(actors).size,3);
for(const change of [
 rows=>rows.pop(),
 rows=>rows[0].role='operator',
 rows=>rows[1].revoked=true,
 rows=>rows[2].issuer='other',
 rows=>rows[1].publicKey=rows[2].publicKey,
 rows=>rows[0].publicKey.raw=authorizationKey.x,
 rows=>rows.push({...rows[2],role:'maintainer'}),
 rows=>rows.push({...rows[0],subject:'uor://unrelated'})
]){
 const rows=structuredClone(actors);
 change(rows);
 assert.throws(()=>check(rows),/isolated machine role|machine keys/);
}
console.log('Three isolated machine roles verified and eight substitutions refused');
