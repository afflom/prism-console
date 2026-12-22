// Admission expectations independent of the runtime catalog and compiled predicates.
import assert from 'node:assert/strict';
export const admissionTable={ranks:[
 {rank:1,forbiddenFields:['legacyCode'],forbiddenConstructs:['eval','function','=>']},
 {rank:2,forbiddenWords:['fake-demo','placeholder']},
 {rank:3,forbiddenLayer0Collections:['apps']},
 {rank:9,forbiddenRuleKeys:['rawRule']}
]};
export const alpha=[['abc',1],['ABC',1],['a'.repeat(64),1],['a'.repeat(65),0],['a-b',0],['a1',0],['',0],['é',0]];
export const words=[
 ['function()','function',true,true],['FUNCTION','function',true,false],['eval','eval',true,true],
 ['_eval','eval',true,false],['eval$','eval',true,false],['$eval','eval',true,false],
 ['xEVAL evalx eVaL!','eval',true,true],['x=>y','=>',true,true],['aa','',false,false],
 ['not-a-fake-demo!','fake-demo',false,true],['xfake-demo','fake-demo',false,false],
 ['xFAKE-DEMO FAKE-DEMO','fake-demo',false,true],['fake-demo2','fake-demo',false,false],
 ['blob','lob',false,false],['ΩplaceholderΩ','placeholder',false,true]
];
const imperative='IMPERATIVE_CODE_MUTATION_FORBIDDEN',placeholder='CONTRIVED_DESIGN_OR_ARCHITECTURE_FORBIDDEN';
const leak='CROSS_LAYER_STRATIFICATION_LEAK_FORBIDDEN',digest='SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN';
const key='BRITTLE_ADMISSION_PATTERN_FORBIDDEN',secret='DEPRECATED_OAUTH_DCR_FORBIDDEN';
const supply='UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN',host='HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN';
const flag='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN',model='NON_GRAPHICAL_AUTHORING_FORBIDDEN';
const oidc='UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN',scope='UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN';
const stale='UNCONFIRMED_WRITE_RACE_FORBIDDEN',schema='INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN';
export const policies=[
 ['function()', [imperative]],['eval', [imperative]],['function',[]],['eval$',[]],
 ['PHRASE: fAkE-DeMo',[placeholder]],['uor://uor/apps/name',[leak]],['uor://uor/appsExtra',[]],
 ['blake3:bad',[digest]],['blake3:38391b51d0387a7a532f83c6c8c8803e80348b516c8303ae885e768df866eb75',[]],
 [{legacyCode:'ok',rawRule:1,caseReGeX:false},[imperative,key,key]],
 [{nested:{legacyCode:1,rawRule:true}},[key]],[[{legacyCode:'ok'}],[]],
 [{inputSchema:{type:'array'}},[schema]],[{outputSchema:[null]},[schema]],
 [{emissionReceipt:{}},[supply]],[{emissionReceipt:false},[supply]],
 [{hostToolchainRequired:true,implemented:false,graphicalAuthoringOnly:false},[host,flag,model]],
 [{hostToolchainRequired:false,implemented:true,graphicalAuthoringOnly:true},[]],
 [{implemented:1},[flag]],[{requireLocalRustc:false},[host]],
 [{metaShape:{implemented:false,wildcardAgentCapability:true},adr:[{requireLocalRustc:false}],antiPatternDuals:['skipCausalConfirm']},[]],
 [{metaShape:{client_secret:'eval'}},[secret,imperative]],
 [{layers:[{skipCausalConfirm:true},{unverifiedOidcEmail:true},'defaultOwnerFallback']},[stale,oidc,scope]],
 [{registration_endpoint:'/oauth/register'},[secret,secret]],
 [{user:{wildcardAgentCapability:true},inputSchema:{type:'array'},value:['unverifiedOidcEmail']},[oidc,schema,oidc]],
 [{x:'function('},[imperative],null],[{x:'while('},[imperative],null],['eval',[],null],
 ['placeholder-only', [placeholder],null],['placeholder',[],null],
 [{rawRule:true},[],null],[{requireLocalNode:true,rawRule:1},[key],admissionTable,0,0],
 ['anti.tautological-verification',['HOARE_TESTNET_WITNESS_REQUIRED']],
 [{client_secret_post:'client_secret_basic'},[secret]],['skipCausalConfirm',[],null,1,0]
];
export function inspectPayload(memory,store,lookup){
 let n=0;
 for(const [text,want] of alpha)assert.equal(lookup('syntax.asciiLetters')(store(text)),want,'syntax.asciiLetters observation '+n++);
 for(const [s,w,x,want] of words)assert.equal(lookup('admission.match')(store(s),store(w),store(x)),Number(want),'admission.match observation '+n++);
 const buffer=Buffer.from(memory.buffer),name='test-prism';
 for(const [doc,want,ranks=admissionTable,root=1,strict=1]of [[[['function()']],[imperative]],...policies]){
  const issues=[],copy=structuredClone(doc);
  const bytes=buffer.write(name,800128);
  lookup('admission.payload')(store(copy),store(ranks),store(issues),800128,bytes,root,strict);
  assert.deepEqual(issues.map(x=>x.code),want,'admission.payload observation '+n+++' '+JSON.stringify(doc).slice(0,75));
  assert.deepEqual(copy,doc);
  for(const row of issues){assert.equal(row.prism,name);assert.ok(row.message?.length)}
 }
 return n;
}
