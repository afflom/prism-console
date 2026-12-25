// Declarative replay reference for workspace.load -> ledger.entries.
// readActivation is an internal capability of the release resolver, never
// an MCP argument. It must revalidate the current approved head and return
// only authenticated, unredacted assets from that same signed bundle.
// This projection cannot itself authenticate a head, establish freshness,
// admit a promotion, sign in an actor or authorize a private operation.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {canonical} from './canonical.mjs';
import {membershipOperations,membershipViews} from './membership-policy.mjs';

const model=name=>JSON.parse(readFileSync(new URL('../models/'+name+'.json',import.meta.url)));
const {activation,workspace,binding,unavailable}=model('ledger-genesis');
const root=model('authority-root');
const {publisher,scope,schema}=membershipViews().machine;
const personal=new RegExp(binding.subjectPattern);
const hash=value=>createHash('sha256').update(value).digest('hex');
function check(ok){if(!ok)throw Error(unavailable)}
const rawKey=value=>typeof value==='string'&&/^[\w-]{43}$/.test(value)&&
 Buffer.from(value,'base64url').toString('base64url')===value;

function observe(readActivation){
 const {head,assets}=readActivation();
 const p=head.predicate;
 check(head._type===activation.statement&&head.predicateType===activation.predicate&&
   p.type===activation.type&&/^blake3:[a-f0-9]{64}$/.test(p.kernelBundleBlake3)&&
   /^[a-f0-9]{64}$/.test(p.kernelSha256)&&assets instanceof Map);
 const bytes=path=>Buffer.from(assets.get(path).body);
 const identity=bytes(activation.certificate),body=bytes(activation.snapshot);
 const {certificate}=JSON.parse(identity),genesis=JSON.parse(body);
 check(hash(canonical(certificate))===root.certificateSha256&&publisher===root.subject&&
   certificate.subject===publisher&&certificate.issuer===root.issuer&&certificate.type===root.type);
 const site=genesis.workspace;
 check(genesis.type===workspace.type&&genesis.version===p.version&&site.version===p.version&&
   site.channel===workspace.channel&&site.policyPinMatches===workspace.policyPinMatches&&
   site.uri===root.namespace&&site.revision===genesis.revision&&/^[a-f0-9]{64}$/.test(site.revision));
 for(const resource of scope){
   const organizations=genesis.organizations.filter(o=>o.uri===resource);
   check(organizations.length===1&&organizations[0].steward===publisher);
 }
 return {genesis,certificate,stamp:[hash(canonical(head)),hash(identity),hash(body)]};
}

function project({genesis,certificate}){
 const protocol=genesis[binding.source];
 check(protocol?.type===binding.type);
 const rows=protocol[binding.field];
 check(Array.isArray(rows)&&rows.length>0);
 const groups=new Map(),keys=new Set();
 for(const row of rows){
   const {subject,role,publicKeyRaw}=row;
   check(typeof subject==='string'&&personal.test(subject)&&!scope.includes(subject)&&
     rawKey(publicKeyRaw)&&publicKeyRaw!==certificate.publicKey.raw&&
     schema.properties.role.enum.includes(role)&&scope.includes(row.resourceUri));
   if(!groups.has(subject)){
     check(!keys.has(publicKeyRaw));
     keys.add(publicKeyRaw);
     groups.set(subject,{role,publicKeyRaw,rows:new Map()});
   }
   const group=groups.get(subject);
   check(group.role===role&&group.publicKeyRaw===publicKeyRaw&&!group.rows.has(row.resourceUri));
   group.rows.set(row.resourceUri,row);
 }
 const issuedCertificates=[];
 for(const [subject,group] of groups){
   const {publicKeyRaw,role}=group;
   const expected=membershipOperations({subject,publicKeyRaw,role});
   check(expected.length===group.rows.size);
   for(const {op,...row} of expected)
     check(op===binding.operation&&same(group.rows.get(row.resourceUri),row));
   issuedCertificates.push({certificate:{issuer:publisher,subject,role,publicKey:{raw:publicKeyRaw},revoked:false}});
 }
 check(issuedCertificates.some(x=>x.certificate.role===binding.requiredRole));
 return issuedCertificates;
}

export function ledgerGenesis({readActivation}){
 return function read(){
   try{
     check(arguments.length===0);
     const view=observe(readActivation),issuedCertificates=project(view);
     const assertCurrent=()=>{
       try{check(same(view.stamp,observe(readActivation).stamp))}
       catch{throw Error(unavailable)}
     };
     assertCurrent();
     return {available:true,issuedCertificates,assertCurrent};
   }catch{return {available:false,error:unavailable}}
 };
}
