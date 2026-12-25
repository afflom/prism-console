// Review only. The account signature proves control of an enrolled key.
// The issuer must independently authenticate the supplied current evidence,
// confirm exclusive first use and approve the statement before signing.
// Nothing in this file signs, installs an appointment or writes publisher state.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as same} from 'node:util';
import {canonical} from './issuer/verifier/canonical.mjs';
import {verifyAccount} from './issuer/verifier/authority-account.mjs';
import {membershipOperations} from './issuer/verifier/membership-policy.mjs';
import {makeStatement} from './attested.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
const load=name=>JSON.parse(readFileSync(new URL('./issuer/models/'+name+'.json',import.meta.url)));
const check=ok=>{if(!ok)throw Error('First appointment evidence refused')};
function prepare(input){
 const {enrollment,appointment:approval,head,issuedAt,expiresAt}=structuredClone(input);
 const pin=load('authority-root'),publisher=load('issuer-certificate'),model=load('issuer-projection');
 const {issuer,subject:organization,certificateSha256}=pin;
 check(sha(canonical(publisher))===certificateSha256&&model.certificateSha256===certificateSha256&&
   publisher.type===pin.type&&publisher.publicKey.alg===pin.alg&&publisher.issuer===issuer&&
   publisher.subject===organization&&model.publisher===organization&&head.publisher===organization&&
   head.authorityKappa===publisher.authorityKappa);
 const {head:current,receipt,mandate,appointments,grantContinuity,maintainerCount}=approval;
 check(['authorityKappa','bindingHead','revision','logIndex'].every(k=>current[k]===head[k])&&
   same(receipt,head.receipt)&&grantContinuity===model.grantContinuity&&head.grantContinuity===grantContinuity);
 if(Object.hasOwn(current,'candidateUuid'))check(/^[a-f0-9]{64,128}$/.test(current.candidateUuid));
 check(mandate.issuer===organization&&mandate.canAppoint===true&&mandate.revoked===false&&
   mandate.authorityKappa===current.authorityKappa&&mandate.bindingHead===current.bindingHead&&
   same(mandate.scope,model.scope));
 check(Array.isArray(appointments)&&appointments.length===1&&maintainerCount===1);
 if(Object.hasOwn(approval,'issuerRosterSha256'))check(approval.issuerRosterSha256===sha(canonical(appointments)));
 check(enrollment.human===true&&enrollment.active===true&&enrollment.revision===current.revision&&
   enrollment.logIndex===current.logIndex);
 const {subject,publicKeyRaw}=verifyAccount(enrollment.envelope,enrollment.accountSha256);
 const [grant]=appointments;
 check(grant.subject===subject&&grant.publicKey.raw===publicKeyRaw&&publicKeyRaw!==publisher.publicKey.raw&&
   grant.issuer===organization&&grant.human===true&&grant.role==='maintainer'&&grant.revoked===false&&
   Number.isSafeInteger(grant.epoch)&&grant.epoch>=0);
 const bindings=membershipOperations({subject,publicKeyRaw,role:grant.role});
 check(same(bindings.map(row=>row.resourceUri),grant.scope)&&same(grant.scope,model.scope));
 const certificate={issuer:organization,subject,role:grant.role,publicKey:{raw:publicKeyRaw},revoked:false};
 if(grant.attestedClaims!==undefined)certificate.attestedClaims=grant.attestedClaims;
 const directory={type:model.directoryType,publisher:organization,issuedCertificates:[{certificate}]};
 const directorySha256=sha(JSON.stringify(directory));
 if(Object.hasOwn(head,'directorySha256'))check(head.directorySha256===directorySha256);
 const statement=makeStatement({head:{...head,directorySha256},issuedAt,expiresAt,directory});
 const now=Math.floor(Date.now()/1000);
 check(issuedAt<=now&&now<expiresAt);
 return statement;
}

export function prepareFirstAppointment(input){
 try{return prepare(input)}
 catch{throw Error('First appointment evidence refused')}
}
async function main(){
 if(process.argv.length!==2||process.stdin.isTTY)throw Error();
 const chunks=[];
 let total=0;
 for await(const chunk of process.stdin){
   total+=chunk.length;
   check(total<=12*1024*1024);
   chunks.push(chunk);
 }
 const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,total));
 process.stdout.write(canonical(prepareFirstAppointment(JSON.parse(text))));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 main().catch(()=>{
   console.error('First appointment evidence refused. No statement prepared.');
   process.exitCode=1;
 });
