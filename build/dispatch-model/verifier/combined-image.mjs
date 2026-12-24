import {interactionPolicyLayout} from './driver-instructions.mjs';
// Rebuild the combined image from the reviewed Studio image's rules. The image
// writes 247 of those rules in fewer bytes: shorter names, paths in one piece,
// repeated operands named once, and one shared text test. Read each back in its
// reviewed spelling, so the earlier review still decides, and lower the
// installed rule. docs/evidence/combined-assembly.md has the comparison.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from './canonical.mjs';
import {digest} from './lowering.mjs';
import {expandPlans} from './compiler-parts.mjs';
import {callsPresence,presence,readable,restore} from './combined-names.mjs';

export const combinedImage='e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536';
const bytes=readFileSync(new URL('./combined-names.json',import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'),'ad8d6513dc77e135b967fea159d89cddd7c25675da6e04dd8d0ac01dbafedde7','Changed name table');
const table=JSON.parse(bytes);
const catalog='compiler.intrinsicCatalog';
// Every rule of 0305ecf7 in slot order, with its digest.
export const baseRules='4f32285a892049e248cfc2ca9a0492cc266903afb0a65717a4b9685d469f66e1';
// Seven rules do something else than in 0305ecf7. Each has its digest there,
// here, and in the spelling that the checks below read.
export const changedRules={
 'release.preview':['6306ee78c6b6239f3ed3f18b82ece0b7dd465267b4a0c48351cd3d7426ee5e10','bf29691b0a839a8609ca98812e4222196a13ebdc99d9a7b6a8a2b3f3036e2df4','e50227baa8b1f0c727cb50bd0ffacb2387298ecf607673e28cd266be455134fb'],
 'compiler.editDecision':['ca4f79e75c1f0c519255ae2eb9600d08ddb6c0a6ffe5f96c2d9a0c9d2f49ffb9','055bdc32913d6f107d9bca590db92cf60d6567680f6b6274dc24dbe928361754','6accfa32b6986a28f3105ddd5f53ac29a0685feb2801ebadea47aea87d1ab201'],
 'compiler.controller':['6a6e387fc021e63de17883f9d7ade7694797fb1566d16792aa5fd36627864efe','e1fc4b59c04cda7ac195fc83bd85ba9f417f1de750f6d71ea57599026a4529e0','37471f6d73965b511716b45b2a3e156e613758886547780e4b9954a5d9d4e9a8'],
 'compiler.edgeHost':['44b70011a799b11ac9b19faebe38f6b2e8572887a87a3363c00de47101f011da','307708a79d84f5675ceb5f066fb8c1be50160abc3a5f10648041fdc98896fe16','307708a79d84f5675ceb5f066fb8c1be50160abc3a5f10648041fdc98896fe16'],
 'compiler.workspaceCheck':['c5cd0873fabf4db6a39509eb6bcfd860e53085dd5a605f545a83a198e3d3494b','347f75b61ccd45d2a20aa4b6e044ea6a78b01d3b0d05701ac7cb6126eb89ef96','61e6bd62a4a72194aa310a7cf03f729d4d01331f630aab928b29b9b538cd27ba'],
 'compiler.assetDocuments':['a64bc79d88e89e119dd6ec87c823a0391dbb605522102a58eaa00c926f41b8af','14aec39cda7f6555e057edaf620aafe23f8f40f23bfbb2669a43fb2cfa5e2155','b11afcd4358bb721268deb4458c68ce845086001261e6177908d4e6f780c7d1c'],
 [catalog]:['db05190ce8a0c1ce4fb8c29e0addf6638492c9334cdb35bda2f3781e1d00a610','36f5b977309b02d0c3b3f8ac014d885c145ee0d69857220424292da61d9c9f44','8f1f5f4375932500efb42bb9d8fcbd287d7037a4e20d28be3939b96f8c5184f9']
};
// The same rule once its last reviewed names are back, there and here.
const finalLayouts={'compiler.workspaceCheck':['5b724134463f164ef6162dfce4d1b28e73bdc1cd767dda423ab0c2b7e561d554','c86d9dba733b1add428ad54d284f82563abdb45648c98019953424fbab20502d']};
export const presencePort={service:presence,kinds:'v',action:'test',context:[],dependencies:[],layouts:['e118db7f4632efcf242c4038a0069dc2e1cad15388b100f9d77b6f7dfb5fe436']};
const presenceRow=({service,...port})=>({type:1,derive:'projection',service,...port});
const openCatalog=rule=>{
 const {terms,...plan}=rule.actions.actions.expandPlan;
 return {...rule,actions:{...rule.actions,actions:expandPlans({...rule.actions.actions,expandPlan:plan},terms)}};
};
export const sharedImage='51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb';
export const browserParent='72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800';
export const declaredParent='b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909';
export const checkpointMcpBrowserParent='07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416';
export const inventoryBrowserParent='f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90';
export const isMcpBrowser=image=>image===checkpointMcpBrowserParent||image===inventoryBrowserParent;
export const selfTestParent='9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f';
export const sharedEnrollmentParent='5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2';
export const combinedEnrollmentParent='54f2c2b8855bf6203fab0281664bbe036e4db7411da5fc532ac6cda45ca9ce2a';
export const enrollmentParent='3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1';
export const signingParent='d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0';
export const selfTestParents=Object.freeze([selfTestParent,declaredParent]);
export const isCombined=image=>selfTestParents.includes(image)||isMcpBrowser(image)||image===sharedEnrollmentParent||image===combinedEnrollmentParent||image===enrollmentParent||image===signingParent||image===combinedImage||image===sharedImage||image===browserParent;
// The shared browser changes exactly two service layouts relative to
// the issuer transport. Both still restore to the same Studio slots.
export const sharedRules={...changedRules,
 'compiler.controller':[changedRules['compiler.controller'][0],'8c2529aa49c877e8e02c26dbc8856e65b9a84fd670a9ef6dfbf924ac3c997313','75f27ff0f1c1c47356a8f2c69467dfd0265e9af566dd77077131f904760d02fb'],
 'compiler.assetDocuments':[changedRules['compiler.assetDocuments'][0],'6cf33b15d5688d666c9c57bb94b70671795a359a565b34d4ecf24645558e2bd9','dd5fee3d870cd740d1823efd6a9fb35e872b00e447b46b6b24cffbd7d804b9ce'],
};
// The ordered browser changes the browsing and editor guards. The worker
// adds its dispatch guard and projection. Both stay in their Studio slots.
const edgeLayout='82b60cc45305d55a6a23fd78427e53b7cbf41f0f23b6ae335392d6dac26d3efb';
export const browserRules={...sharedRules,
 'compiler.controller':[sharedRules['compiler.controller'][0],'a61ed22fe6f197a5b980cfd8ad235162f423976d105499df5f00de12167d0994','a5064506a6f218107fa5e20f4daaa8829c68f80f43f86f88e389b606f70208d4'],
 'compiler.edgeHost':[sharedRules['compiler.edgeHost'][0],edgeLayout,edgeLayout],
};
const driverLayout='c026be0fc2c0a287cfb3b9aa18bcbba1d42524095451a559838f35a4e6cf2dc9';
export const signingRules={...browserRules,
 'compiler.controller':[browserRules['compiler.controller'][0],'c745c88b7893339e847e1b450316c8682020100eb703fe1d7cd2d4ba540e8065','582f3dda563232907e831060897325db3c6c48696d0229d155a860fac6af0c51'],
 'compiler.driverModule':['926ebb0fe50e832313501cd3bb54f6cf4c5f734c6b0f9998bd7bd7d356d0e4db',driverLayout,driverLayout]
};
// The enrollment image changes only the controller rule from the signing reader.
export const enrollmentRules={...signingRules,
 'compiler.controller':[signingRules['compiler.controller'][0],'80378a1b5b547a01e02dd7d1234ab79f0fc1a7425e0c89b1c8202a0f6beae3e6','776b484978f2cc8d8e27cf06feba822df2b2910364ffcd028d075592f8eb71eb']
};
export const combinedEnrollmentRules={...enrollmentRules,
 'compiler.controller':[enrollmentRules['compiler.controller'][0],'3ecc0375e91cb2b1b23dc0ffcae36046af45acedbd936f96eaf935c1517a23a4','eb29539734ee6e43b0927b1484e91cb2ca50cad42c4a7d196bb06bafb6eeabfb'],
 'compiler.edgeHost':[enrollmentRules['compiler.edgeHost'][0],'16648a201dec60e1e9393c122b8d521b6f21697eda091861c30c634587e0f724','16648a201dec60e1e9393c122b8d521b6f21697eda091861c30c634587e0f724']
};
const sharedWorker='5ac0e2c58217404f436cdc02843bedf1208a393eec2f4f48efb7616efe631d3f';
export const sharedEnrollmentRules={...combinedEnrollmentRules,
 'compiler.controller':[combinedEnrollmentRules['compiler.controller'][0],'c523f72472d72007821b2d532141c0a2c8a60071ae972a9f63f3e2566bb85cfd','00d480782dfd340ce3f0e16dc9783ad91ddeb4a7bd40d8d2080cc24e088dfb65'],
 'compiler.edgeHost':[combinedEnrollmentRules['compiler.edgeHost'][0],sharedWorker,sharedWorker]
};
export const selfTestRules={...sharedEnrollmentRules,
 'compiler.controller':[sharedEnrollmentRules['compiler.controller'][0],'02ced64bdfe2f8cbfb83c47e2b4f0da1838ed260e09516b76977ac031afc04d3','75035b675d3d41d6f41437b895ab096c8a135bb45ab47ca6aa9a58d311078987'],
 'compiler.edgeHost':[sharedEnrollmentRules['compiler.edgeHost'][0],'4a6dd56f3f21251465daabd91a1e22ca16674828668cb4f434921f9b29381f22','4a6dd56f3f21251465daabd91a1e22ca16674828668cb4f434921f9b29381f22'],
 'compiler.driverModule':[sharedEnrollmentRules['compiler.driverModule'][0],interactionPolicyLayout,interactionPolicyLayout],
};
// Audited combined checkpoint + split-issuer + MCP OAuth + browser-signer base
// (07fe94c2). All 738 service slots still verify against baseRules (0305ecf7).
export const mcpIncomingServices=Object.freeze([
 'oauth.client','oauth.exchange','oauth.resourceIndicator','rpc.authenticationRequired',
 'ingress.client','ingress.authorize','ingress.bearer'
]);
export const checkpointMcpBrowserRules={...selfTestRules,
 'oauth.client':['aab57780a72bb9d4a3feced8415f52a1b6879aa02e9757c081e9771cd12d040a','8be776d4d8b8f30ca9f86d81a1572f732c04d6ba1df97302d7fbf1153b4d4161','8be776d4d8b8f30ca9f86d81a1572f732c04d6ba1df97302d7fbf1153b4d4161'],
 'oauth.resourceIndicator':['878f26843a521fec612dc77f68d737bc606333318d0de1366c9c204ba1cc478c','1883a079523339a864ba514bcc5ffc0fc06911104aedd11b1b22fb250d2850d9','1883a079523339a864ba514bcc5ffc0fc06911104aedd11b1b22fb250d2850d9'],
 'rpc.authenticationRequired':['2c9852db38f9b0a9e9e85f193e8dce2053b93ff3cc6ae0fdb468b4414805faec','15d84dc61afd07072a95a2bcc99c830dcce8bbbf346359ef6ae2f0fa39e29ea5','15d84dc61afd07072a95a2bcc99c830dcce8bbbf346359ef6ae2f0fa39e29ea5'],
 'oidc.issueClaims':['ee19739aabfe5a4144e91a05e8ff2028ec2ec158b60fdb2ebb3b6ed6ffc2f2f3','46bdfb5ba855b112d385cfb9817674bc6b8bfed197d3873ea1e692bf1c4144db','46bdfb5ba855b112d385cfb9817674bc6b8bfed197d3873ea1e692bf1c4144db'],
 'oauth.authorize':['e6c37158575fb0a6568d4a76046433ef29ed736c6459a9b8639fedf40551cfad','d822685b7d03fc9793e5fde4289d7e150e4d35e4a28ab6a5984e031f35cce578','98f23e654eedc6cff13b6d910bb2789971c79b23dc2cd6679e49e79ae00ec8cf'],
 'oauth.exchange':['bfd0891e1a7f8ba33d316256f8d53f01bc4fdcb29912a1cdd97a48036ede2bbd','516e0160aa36dffa2fc9d712be92abef48b72c01f12953f284060db37a3c6fa2','9a4cc73ae2a65d7a90a92b0cc29d9440f6e0e0d9749ddca7846503f2903df3b2'],
 'compiler.controller':[selfTestRules['compiler.controller'][0],'8779923f090ba638ec2a298cdbca362b02e01f2af2f3c3edc2b5699f6983a2ea','d00aa4581247b5ec8fd4390fa6e5a39952b32f6cfa62631a83c1cf3ad275ea72'],
 'compiler.edgeHost':[selfTestRules['compiler.edgeHost'][0],'198ea2a7a3d1398e335b75deab5baa0961a186e216294cc01e81d9aaecfe14cf','198ea2a7a3d1398e335b75deab5baa0961a186e216294cc01e81d9aaecfe14cf'],
 'edge.response':['2c468ef7ba84e64cfcf92a08aabc5464ba169c23d70bf525104b771880de9228','69414ab9415b045f3e4b6349475ab7e90e6c232d49057952b198b84b5235b648','d4b4b44e61d7c0cdf7fa29879f9060ff656d30b5240d1f69e0918e82d1611763'],
 'ingress.client':['eb3622ae9490ba2f1c3fce2a21c38fd5835d541321419b8c4c534ec37eb50faf','a4dc8b63f1c30736cb78b37d66a25a9508734cf9a394d4b9dcf2137513ec5686','a4dc8b63f1c30736cb78b37d66a25a9508734cf9a394d4b9dcf2137513ec5686'],
 'ingress.authorize':['480addc284c3326ec03283987ae5e9eeb5e5241d24f6c236045d56f35a29296c','3fbe1b409decdd7f98837cb990629062a560474d2f8eea020c08ee0b081e74fb','66cd28b9ad2cb64c4c64d7cf1a1913d11260623100fc1c665442cbd219968117'],
 'ingress.bearer':['96a077c9db06ecef58f8c09cc9bf56107f3bd5a0ddf9d13a8ceff6ae1011a198','12001bda4608d25b9858f711056d09852aac7429b05c9e3e90c518829e8b6552','0a6bdae692f9b05961d00df1acf1d0a241af4e45575b213283781ef910e62812'],
};
// Audited compact-inventory browser base (f2d080a8) built directly from
// 07fe94c2; changes only compiler.controller's pinned signingJourney digest.
export const inventoryBrowserRules={...checkpointMcpBrowserRules,
 'compiler.controller':[selfTestRules['compiler.controller'][0],'51f133630bd5f20c0c09df45411d8631e1a645ced1a3c5024d1bfdd68e252f89','fddd202e9a9f57054e115c2fb52d2824485d87dd4d85fcea03306596f48fa1f4'],
};
// Read the installed rules back. `rules` gets the reviewed spelling and `rows`
// lose the shared text test, so that both match the reviewed Studio image.
// `before` has the rules without edits. The caller replays an edit itself, so
// an edited rule is read as it stands and its original has to match.
export function restoreCombined(rules,rows,before=rules,image=combinedImage){
 assert.ok(isCombined(image));
 const pins=image===inventoryBrowserParent?inventoryBrowserRules:image===checkpointMcpBrowserParent?checkpointMcpBrowserRules:selfTestParents.includes(image)?selfTestRules:image===sharedEnrollmentParent?sharedEnrollmentRules:image===combinedEnrollmentParent?combinedEnrollmentRules:image===enrollmentParent?enrollmentRules:image===signingParent?signingRules:image===browserParent?browserRules:image===sharedImage?sharedRules:changedRules;
 const installed={},parts={},callers=[],last=rows.findIndex(row=>row.service===presence);
 assert.deepEqual(rows[last],presenceRow(presencePort),'Changed text test');
 assert.equal(digest(rules[presence]),presencePort.layouts[0],'Changed text test');
 const order=[];
 for(const row of rows.slice(0,last)){
  const {service}=row;if(!service)continue;
  const rule=rules[service];
  if(row.layouts)assert.equal(row.layouts[0],digest(rule),'Changed rule '+service);
  const calls=callsPresence(rule);
  if(calls){assert.equal(row.dependencies.at(-1),presence);row.dependencies=row.dependencies.slice(0,-1);callers.push(service)}
  assert.ok(!row.dependencies?.includes(presence),'Undeclared text test in '+service);
  installed[service]=rule;
  let next=rule;
  if(digest(before[service])!==digest(rule)){
   assert.ok(!Object.hasOwn(table,service)&&!Object.hasOwn(pins,service)&&!calls,'Unsupported edit of '+service);
   order.push([service,digest(before[service])]);continue;
  }
  if(service===catalog)next=openCatalog(rule);
  else if(Object.hasOwn(table,service)){parts[service]=restore(rule,table[service],Object.hasOwn(pins,service));next=parts[service].reviewed}
  const now=digest(next),pin=Object.hasOwn(pins,service)&&pins[service];
  if(pin)assert.deepEqual([digest(rule),now],pin.slice(1),'Changed rule '+service);
  order.push([service,pin?pin[0]:now]);
  rules[service]=next;if(row.layouts)row.layouts[0]=now;
 }
 assert.equal(digest(order),baseRules,'Rules differ from the reviewed image');
 return {installed,parts,callers};
}
// The rules to lower, once the last reviewed names are back.
export function loweredRules({installed,parts},rules){
 return Object.fromEntries(Object.entries(rules).map(([service,rule])=>[service,
  Object.hasOwn(parts,service)?readable(parts[service],rule):rule]));
}
// The image as the ports of the reviewed one describe it, one slot shorter.
export function withoutPresence(kernel,factor){
 const slot=kernel.functions.findIndex(row=>row.service===presence);
 return {kernel:{...kernel,functions:kernel.functions.toSpliced(slot,1)},factor:{...factor,
  ...(factor.recordChanges?{recordChanges:factor.recordChanges.map(change=>({...change,index:change.index-Number(change.index>slot)}))}:{})}};
}
// Declare the shared test in its slot, after the reviewed services and before
// any that an edit added. Then declare each call to it.
export function presencePorts(declared,kernel,callers,studioImage){
 const ports=Object.values(declared);
 for(const service of callers){
  for(const list of [ports,kernel.functions]){
   const found=list.filter(port=>port.service===service);assert.equal(found.length,1,service);
   found[0].dependencies.push(presence);
  }
 }
 for(const [service,[prior,next]] of Object.entries(finalLayouts)){
  const port=ports.find(row=>row.service===service);
  assert.deepEqual(port.layouts,[prior]);port.layouts=[next];
 }
 if(isMcpBrowser(studioImage)){
  const byService=new Map(Object.entries(declared).map(([k,v])=>[v.service,k]));
  for(const service of mcpIncomingServices){
   const key=byService.get(service);assert.ok(key,'Missing port '+service);
   const prior=declared[key];
   declared[key]={...prior,context:prior.context.includes('incoming')?[...prior.context]:[...prior.context,'incoming']};
  }
  for(const [service,layout] of Object.entries({
   'oauth.authorize':'b7da2d210c51c0a62c2f2230251c3586bcb6899acbe8136b30d185f159de4d41',
   'oauth.exchange':'9a4cc73ae2a65d7a90a92b0cc29d9440f6e0e0d9749ddca7846503f2903df3b2',
   'edge.response':'39e01350617b5f4803dfcdfee04132d13b9b6026c88a327669f3c166b063821c',
   'ingress.client':'400f002ac427af2c8d6aae94037d7931958ea47c99be6b73e38a8e90fb557898',
   'ingress.authorize':'8aa67a535bef5c471708281716f3964a44b04846fb3b45110d376fb4940afd49',
   'ingress.bearer':'42626e3167d5f3d2780be73f877e505ae5092cc5fc239a4a64f6c266861c966c'
  })){
   const key=byService.get(service);assert.ok(key,'Missing layout port '+service);
   declared[key]={...declared[key],layouts:[layout]};
  }
 }
 const slot=kernel.functions.findIndex(row=>row.service===presence);
 const later=kernel.functions.slice(slot+1).map(row=>'extension:'+row.service).map(key=>{
  assert.ok(Object.hasOwn(declared,key),key);const port=declared[key];delete declared[key];return [key,port];
 });
 for(const [key,port] of [['extension:'+presence,structuredClone(presencePort)],...later])declared[key]=port;
}
