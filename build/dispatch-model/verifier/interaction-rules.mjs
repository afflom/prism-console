import {usesDisplaySession} from './driver-instructions.mjs';
// Check that the interaction runtime reads its decisions from the source model,
// and that only the listed code applies them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),input=$input=>({$input});
export const marker='@prism:interactionRules@';
const model={$get:[input('ui'),'interactionRules']};
export const field={$json:model},projection={$get:[input('root'),'runtime','interactionRules']};
export const branch=rest=>({$branch:[{$equal:[input('piece'),marker]},field,rest]});
export const fixed=digest=>({$equal:[{$blake3:{$canonical:model}},digest]});
// The rules as written, and their digest in the compiler.
export const rules='cbcad207efccf3da07d945d43104e475308ca6855cf48c61fbe9e710c3e1c2d6',compiled='342beaa855b5dbb69636035161c4a6ca48e2a29dac9d56a6b87bd6547e8777d5';
// The rules after bootstrap/interaction-dispatch.mjs separates service/action/
// template selection and commit decisions from the installInteractions interpreter.
export const dispatched={rules:'1dfaaea5b8da3b183b0f2a700277ac75b707c3fee73f5ce603027fc0f846e328',compiled:'b6f7505676653ccfe4a37ade0e68e57d6d141746564e1c3d378b26e78e7dc4c3'};
export const privateRowReview={"rules":"2ffafb29b570f3350485ed9719da4a4855c7c04371faa37ddecc6705bd4c04a1","compiled":"6f141abf73d5d1b5b1ad91e834f483d71fe26f3f150edd1a563f9758b2ad8062","helpers":["5dbeb2b209094a8eb3b37e8c1e987da762931df3ee7791ba8c6a1254ce537556","9b3837f5aef14b444a23bb018032ce220f475f37d219d30ab8e3f559b0e645e6","befc0c42b405335932e09f87188c5194962080dd203695d7844a1b3c948c4ebf","1a86daaa6f82eef7d33745dab28425dea71a63d4fdeee48907330063a46416f1","083442dc8dc3ae49fc0ba8bbdca611387ade5973c4623fbf573cf31529b1aabc","cf48df881b000cabb60b1b4069e3ede6016bf7820242e5d0875679fba6b1e37a"]};
// Pure model-derived interactionSources (0 mixed, 84 model) plus roleLabel
// policy extensions (--interaction-policy on shared-enrollment).
export const interactionPolicyReview={
 rules:'7e070fc255dbfd822a24133d177e8d7e0f89ad8a498cace6d8be126f1114d43e',
 compiled:'114e04891f7b05340a801949008fd3d5b05688fccbebe951d0e6388839a95c15',
 helpers:new Map([
  ['selectOperationTemplate','96bc06cdde1be8c23924019c82d6370312f0217de4a0c9358a5ff0418634da62'],
  ['described','17bdf63079e36d5f84b2d70e85cdcdcc85ca7f28b57c8959539cec9912215a51'],
  ['3125fea41c4cc4ca74cdee35972b3ef7c281d92414b8abef3c521809f484d890','f7f9ffa1efbb8ead244ecbdc3dd1c2409439504b1126a75575e2219da9edd9fc'],
  ['template','bdfdf4cac98f028455e5d352421af624563d8132e462ef82b1042e8ea9626e04'],
  ['f814e6378f8d61237fdbaffac7dde34497eb991ec084fd959ec46a1dd555f253','7038c07bb383ee1a4141fb8bb511d1453c7c97807a10c905479b190f51420cb1'],
  ['installInteractions','c7f3f7ec72160c2b5e1f0a03f47d1bb381e50f8a6f3652bfa22a8b4bb26965e0'],
  ['graph.verify','42d3fe3bb9de363c23ee42cecd68c804d3b36d052b7b16761f713a8b972a4c31'],
  ['accountProfile','03cef45a13cf83ccdd73e4ffeeb6326deda7b3f40c6a32ff1dd8eeb2ca2fd130'],
  ['2bbf8a128adb444b14f5d57fb5ad7629b0fb41e5cee3057f241f5b3109dab320','ba0a3e5c6f102758a2747ad826d6075f870a2ec42ba2f8dd52c035ea31e22487'],
  ['value','8d0ac5a118262d307fca308297b2e126ae0ce6a5b0ae992271dd8791b46c3811'],
  ['execute','603762548127e77c6b0ba7dc2de0dcbe6a53799de3860c080ae3069d858aff49'],
  ['c131f7e0a359211eea5dabd2e2917c8d9b53ac30679e4ef4c8299383304ddd96','b6e7d31891ccc52080490acf92629492e71c9e901cdde1efb5051a04742b3a12']
 ])
};
export const dispatchedHelpers=[
 ['flowStep','6f65df39ab924aae844fc29135dbd9e9fbffd6fbaa20611c8f892f2558fb911c'],
 ['flowText','9cfa023cdcab9b024339f73a7dbb1c3f0b7b7fcc6316498fc378b677f2bb9e07'],
 ['interactionSources','738942538816e1fb5f7e0ed3b671083aa8b3cefd16db8d94cc6d19ba63309af6'],
 ['selectOperationTemplate','62f00b54c2047b608953e9efba427ee4f71abf049b3ca6b900d1228e22a4c5d5'],
 ['described','6705aacb87cc1853d80e4724d747357f652e5d4f72f98fcafef166392366a894'],
 ['(anonymous)','3125fea41c4cc4ca74cdee35972b3ef7c281d92414b8abef3c521809f484d890'],
 ['template','1a357ab07bc3a402bd1848c4dbdb45a45806af15b6a8cffef61d3811526deea7'],
 ['(anonymous)','f814e6378f8d61237fdbaffac7dde34497eb991ec084fd959ec46a1dd555f253'],
 ['(anonymous)','d9b7060ddd66f3e6634752e74114fb2ea31a87243109e83ed965b5fed5de8272'],
 ['runInteractionService','d3af3fc4b4113f08bda345de894806e24ce6fe5f7ccbc7dd0048bf0286535266'],
 ['planInteractionPrepare','9af740d4ec33e19671aee7f1440d7ab73318c26a7965c7f1c7f2a4c030f1392a'],
 ['planInteractionSubmit','0bc1245abea1ce37af37c97542e23a8d11bb7888f432fc21acc696e2c3fc52f3'],
 ['readInteractionReceipt','7f20137f65b735be4503f0fce6f0d65d4407fe5f8252bcc617641eff2ace7832'],
 ['installInteractions','5994da53b23d68dabc6dd7b24e45edd9421268e1f0506b0e4066fca02f1fb7cd'],
 ['own','1bb60de372cf8a62b2f6e0e3da07c8abf3a7a6704e6bc5e1c898cad98ac19f7a'],
 ['lookup','ee7dbf778d6e1bd00693f57923ba3306c2f7f7b295160f0a1cc275da6d04031a'],
 ['custody.open','c9832d184f5a8d5fe03f29d9b7c393794cbc507cd9d7f86819b802b0fc476cf9'],
 ['graph.verify','50288a871e0a7b2299312ce203eba7c83ede3c85bba689a4f7067674cc0e420f'],
 ['graph.evaluate','bf0269d4ba91017f62f6d73154394f4372f3d0235c4da7dce33e33cc1d1f2b56'],
 ['subject','27d52063c63bca52ff8d87a9fa8ea809333a90970e4371ba1cb3ca040cb6e33a'],
 ['publicKey','4d15bb24d53022b3c8f73b223121414c2b02dc70964924ce13b015a189bacb2e'],
 ['signedIn','b7c11ca344ef14872d887162b3e4bb95ec041f5c0607414514338e651130cc86'],
 ['accountProfile','5369e2b9c7e4467187caee275a347d77e8b1bcdd23ec6ef97680a96c2da5849d'],
 ['(anonymous)','2bbf8a128adb444b14f5d57fb5ad7629b0fb41e5cee3057f241f5b3109dab320'],
 ['value','cf12c248ee9a8a8192fad982aee423775ab267c68491334bb406a62197f08094'],
 ['sub','15ab32c9e03a24626e1b6457c905da389b4711a1253319c3abb537405439e1ab'],
 ['(anonymous)','700d5cedafbd94c799211eda5004a2a3043bab0e5c89c8ffb3f4cc56043ec72a'],
 ['(anonymous)','65042afa590dfa95830a21b293f4f0d38d1e79c45a49461730ac83bea2b594c8'],
 ['press','edc7583aace000a308f137623c67fdfa444048687835cb5a6f44435cf5d7dd36'],
 ['execute','35d1b4d2544da9be5c1caeeecb7ca4300d6d25501614c75359b4ff924bfee54f'],
 ['get','e3451ba285251c6ca4472f8334d57e57ac47f9d92cc4ea2b3c899eb52b94e575'],
 ['(anonymous)','f6a58a4598992f555dd47937ee274aeff7f45e7644dabb16130040540e4bcb53'],
 ['(anonymous)','d006d7322ef2238e21b906cade57d85ecfd08820af51b9e8ad2091086f95323d'],
 ['(anonymous)','8de3b04f47a7c3b97d98af9a3957c5f11749722ab8d0292cd1ddcfed0469055f'],
 ['(anonymous)','c131f7e0a359211eea5dabd2e2917c8d9b53ac30679e4ef4c8299383304ddd96'],
 ['(anonymous)','511c7f63a1357d5d0b3f152f9d78357d1a9edb432b1556b2a3a50113bd3d98a0'],
 ['(anonymous)','dfbb4c3b5fd565c76adbdabfbb708e134f960a83b1d8541bafee93d79f39d05f'],
 ['(anonymous)','574a03626f1da2c80e1f68fbbe6c7f0fe12c094c7b97f15c6cf65daa454107a2'],
 ['(anonymous)','2f3ea996c207a5b313d8d2ea7985b4f6578f30b5cbbd23a3ed9541a764a4962f'],
 ['(anonymous)','5a4f708c32e3e75b82451ba04e6ee5856ed1ff675e4ed8cac5be6f8ea14d0594'],
 ['(anonymous)','0ddd6f834a41747208d97c16d43331ee219bff0caa182ef9d3cac60c604b0fe5'],
 ['error','9c408858446c54974ddb964660c00c12d8593cff03126f67b48f360677355ed4'],
 ['bindRow','cedaab49ebba1356f6c6d9b1423a2f9af5ee734dd959f0bd678af66e43d1a4d5'],
 ['(anonymous)','1615f523a4410deac1c3a0b3b1b3a2936313fe1856a64ae0807c4eacc68d0424'],
 ['updateStudioValue','223d3b7e8b30d1c6bd60c6435cb7f235727a66ad62fd91517e57520afbcc6c83'],
 ['(anonymous)','4b480ea405e9d6108ed06c5000a8b4de5d7cc75fa574e39124c2601f7beaa79a'],
 ['j','23d6a9f84f303a9acbbf8f18641e4622f0b036a7bfb7c86ae8d26016633079b5'],
 ['o','1dbc1745adbec8924f80a2c6a78010155f23f2045ce5ff4092a8cac459bcf9cd'],
 ['(anonymous)','f2c33eabc381e22f09ad3049398d10158d5e77b2d83770bf026029aa45d64347'],
 ['runPrivateRow','1e0a39685d39ea13643a8f7bd357a506335774150e1a668da1c03972f39352c7'],
 ['revokeSelectedAssistant','688c439d6802d02778428a3a1c17d610a48c2868da6443e0b5b7e9f9961a6585'],
 ['g','4f3845884ce1e65b03da7789f5ca0f0093ccd88344dbe4378b385bb9d7407023'],
 ['(anonymous)','d8a784a8d0a3a697396d820e20428831816a01bb64cc571c17ff327b2d9ddbf1'],
 ['(anonymous)','a4406debdb2fedfe189bed6f34147c11030920af8105b95f678ac1661f88554f'],
 ['o','cf48df881b000cabb60b1b4069e3ede6016bf7820242e5d0875679fba6b1e37a'],
 ['(anonymous)','dec7a076dec41531da7f2d40bd4b896e27d45dd09ecd541190941bf88e6de894'],
 ['renderSettingsFavorites','8e729f4ae7f0040c553861e036a8639625ea1927ab91929ed576d16630cf4f8f'],
 ['(anonymous)','182d924ddd34ec9fd3b4111f96de22105788ecfd1ae00533684b42ecc788711b'],
 ['(anonymous)','a222c24ecaf4d7f2079988dee368649648e53af190eef45184aee23343ade025'],
 ['(anonymous)','dec7a076dec41531da7f2d40bd4b896e27d45dd09ecd541190941bf88e6de894']
];
// Exact bodies of the callbacks in this group. They stay counted until someone
// other than the author reviews them.
export const helpers=[
 ['flowStep','6f65df39ab924aae844fc29135dbd9e9fbffd6fbaa20611c8f892f2558fb911c'],
 ['flowText','9cfa023cdcab9b024339f73a7dbb1c3f0b7b7fcc6316498fc378b677f2bb9e07'],
 ['installInteractions','30361bfca0e7d889ccd70370f90c7b3104d3484806f5f99ca9513434e5b3207e'],
 ['own','1bb60de372cf8a62b2f6e0e3da07c8abf3a7a6704e6bc5e1c898cad98ac19f7a'],
 ['lookup','ee7dbf778d6e1bd00693f57923ba3306c2f7f7b295160f0a1cc275da6d04031a'],
 ['custody.open','c9832d184f5a8d5fe03f29d9b7c393794cbc507cd9d7f86819b802b0fc476cf9'],
 ['graph.verify','50288a871e0a7b2299312ce203eba7c83ede3c85bba689a4f7067674cc0e420f'],
 ['graph.evaluate','df2415a65e8664d3602d0b4a0882978147270919ce5f6713c5c97519c948aa25'],
 ['subject','27d52063c63bca52ff8d87a9fa8ea809333a90970e4371ba1cb3ca040cb6e33a'],
 ['publicKey','4d15bb24d53022b3c8f73b223121414c2b02dc70964924ce13b015a189bacb2e'],
 ['signedIn','b7c11ca344ef14872d887162b3e4bb95ec041f5c0607414514338e651130cc86'],
 ['accountProfile','5369e2b9c7e4467187caee275a347d77e8b1bcdd23ec6ef97680a96c2da5849d'],
 ['(anonymous)','f6e8815ca6e3a3b38f67379c187ed3109e72cb97b68f901e6e12fbb263bff7fb'],
 ['value','4d0beaaffb1f8957744d9cd71d37f1a5af3e0f3053edd21ec30c5710f38b952c'],
 ['sub','15ab32c9e03a24626e1b6457c905da389b4711a1253319c3abb537405439e1ab'],
 ['(anonymous)','700d5cedafbd94c799211eda5004a2a3043bab0e5c89c8ffb3f4cc56043ec72a'],
 ['described','6705aacb87cc1853d80e4724d747357f652e5d4f72f98fcafef166392366a894'],
 ['(anonymous)','3125fea41c4cc4ca74cdee35972b3ef7c281d92414b8abef3c521809f484d890'],
 ['template','10bbc822383ffb02b6e1333cb021a0ed643e53ae60a5fd3eb83503b38ab2c75b'],
 ['(anonymous)','f814e6378f8d61237fdbaffac7dde34497eb991ec084fd959ec46a1dd555f253'],
 ['(anonymous)','22e129439ed5df27610554afc45ebd3c394ef107a5d6c6dfe2b04a03fded3184'],
 ['(anonymous)','65042afa590dfa95830a21b293f4f0d38d1e79c45a49461730ac83bea2b594c8'],
 ['press','edc7583aace000a308f137623c67fdfa444048687835cb5a6f44435cf5d7dd36'],
 ['execute','0a3fa24f4c660a2319ba03578f32fe501de2d04ab1a545eb4203fd10f8adbced'],
 ['get','e3451ba285251c6ca4472f8334d57e57ac47f9d92cc4ea2b3c899eb52b94e575'],
 ['(anonymous)','f6a58a4598992f555dd47937ee274aeff7f45e7644dabb16130040540e4bcb53'],
 ['(anonymous)','d006d7322ef2238e21b906cade57d85ecfd08820af51b9e8ad2091086f95323d'],
 ['(anonymous)','8de3b04f47a7c3b97d98af9a3957c5f11749722ab8d0292cd1ddcfed0469055f'],
 ['(anonymous)','c131f7e0a359211eea5dabd2e2917c8d9b53ac30679e4ef4c8299383304ddd96'],
 ['(anonymous)','511c7f63a1357d5d0b3f152f9d78357d1a9edb432b1556b2a3a50113bd3d98a0'],
 ['(anonymous)','dfbb4c3b5fd565c76adbdabfbb708e134f960a83b1d8541bafee93d79f39d05f'],
 ['(anonymous)','574a03626f1da2c80e1f68fbbe6c7f0fe12c094c7b97f15c6cf65daa454107a2'],
 ['(anonymous)','2f3ea996c207a5b313d8d2ea7985b4f6578f30b5cbbd23a3ed9541a764a4962f'],
 ['(anonymous)','5a4f708c32e3e75b82451ba04e6ee5856ed1ff675e4ed8cac5be6f8ea14d0594'],
 ['(anonymous)','0ddd6f834a41747208d97c16d43331ee219bff0caa182ef9d3cac60c604b0fe5'],
 ['error','9c408858446c54974ddb964660c00c12d8593cff03126f67b48f360677355ed4'],
 ['bindRow','cedaab49ebba1356f6c6d9b1423a2f9af5ee734dd959f0bd678af66e43d1a4d5'],
 ['(anonymous)','1615f523a4410deac1c3a0b3b1b3a2936313fe1856a64ae0807c4eacc68d0424'],
 ['updateStudioValue','223d3b7e8b30d1c6bd60c6435cb7f235727a66ad62fd91517e57520afbcc6c83'],
 ['(anonymous)','4b480ea405e9d6108ed06c5000a8b4de5d7cc75fa574e39124c2601f7beaa79a'],
 ['j','23d6a9f84f303a9acbbf8f18641e4622f0b036a7bfb7c86ae8d26016633079b5'],
 ['o','1dbc1745adbec8924f80a2c6a78010155f23f2045ce5ff4092a8cac459bcf9cd'],
 ['(anonymous)','f2c33eabc381e22f09ad3049398d10158d5e77b2d83770bf026029aa45d64347'],
 ['runPrivateRow','1e0a39685d39ea13643a8f7bd357a506335774150e1a668da1c03972f39352c7'],
 ['revokeSelectedAssistant','688c439d6802d02778428a3a1c17d610a48c2868da6443e0b5b7e9f9961a6585'],
 ['g','4f3845884ce1e65b03da7789f5ca0f0093ccd88344dbe4378b385bb9d7407023'],
 ['(anonymous)','d8a784a8d0a3a697396d820e20428831816a01bb64cc571c17ff327b2d9ddbf1'],
 ['(anonymous)','a4406debdb2fedfe189bed6f34147c11030920af8105b95f678ac1661f88554f'],
 ['o','cf48df881b000cabb60b1b4069e3ede6016bf7820242e5d0875679fba6b1e37a'],
 ['(anonymous)','dec7a076dec41531da7f2d40bd4b896e27d45dd09ecd541190941bf88e6de894'],
 ['renderSettingsFavorites','8e729f4ae7f0040c553861e036a8639625ea1927ab91929ed576d16630cf4f8f'],
 ['(anonymous)','182d924ddd34ec9fd3b4111f96de22105788ecfd1ae00533684b42ecc788711b'],
 ['(anonymous)','a222c24ecaf4d7f2079988dee368649648e53af190eef45184aee23343ade025'],
 ['(anonymous)','dec7a076dec41531da7f2d40bd4b896e27d45dd09ecd541190941bf88e6de894']
];
export function interactionRulesPart(source,drivers){
 const {interactionRules}=source.runtime,at=drivers.controller.indexOf(marker);
 if(!interactionRules&&at<0)return [];
 assert.equal(drivers.controller.filter(p=>p===marker).length,1,'Missing or repeated interaction projection');
 const reviewed=[{rules,compiled},dispatched,privateRowReview,interactionPolicyReview].find(row=>row.rules===sha(canonical(interactionRules)));
 assert.ok(reviewed,'Unreviewed interaction rules');
 const found=[];
 (function visit(x){
  if(!x||typeof x!=='object')return;
  if(Object.hasOwn(x,'interactionRules'))found.push(x.interactionRules);
  Object.values(x).forEach(visit);
 })(source.runtime.services['compiler.assetDocuments']);
 assert.deepEqual(found,[projection],'The interaction rules do not come from the source model');
 const checks=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
 assert.deepEqual(checks.at(-4-['accountSetup','browsing'].filter(name=>source.runtime[name]).length),fixed(reviewed.compiled),'The compiler does not check the interaction rules');
 assert.ok(drivers.controller[at-1].endsWith('const flowRules=')&&drivers.controller[at+1].startsWith(';function flowStep('));
 return [JSON.stringify(interactionRules)];
}
export function matchInteractionHelpers(row,interactionRules,driver){
 // The flows, their named values and the row controls come from the model already.
 if(interactionRules?.servicePolicies){
  const policy=Boolean(interactionRules.pin);
  assert.deepEqual([row.mixed,row.model],[policy?0:1,84]);
  const expected=dispatchedHelpers.slice();
  if(interactionRules.rows){
   const start=expected.findIndex(([name])=>name==='runPrivateRow');
   assert.ok(start>=0);
   const names=['runPrivateRow','revokeSelectedAssistant','g','(anonymous)','(anonymous)','o'];
   assert.deepEqual(expected.slice(start,start+names.length).map(([name])=>name),names);
   for(const [i,name] of names.entries())expected[start+i]=[name,privateRowReview.helpers[i]];
  }
  if(policy){
   const drop=expected.findIndex(([name])=>name==='interactionSources');
   assert.ok(drop>=0);
   expected.splice(drop,1);
   for(let i=0;i<expected.length;i++){
    const [name,hash]=expected[i];
    const nextHash=interactionPolicyReview.helpers.get(hash)??interactionPolicyReview.helpers.get(name);
    if(nextHash)expected[i]=[name,nextHash];
   }
  }
  assert.deepEqual(row.callbacks.map(c=>[c.name,c.sha256]),expected,'Changed interaction helper');
  return;
 }
 assert.deepEqual([row.mixed,row.model],[2,84]);
 const expected=usesDisplaySession(driver)?helpers.map(pair=>pair[0]==='installInteractions'
  ?[pair[0],'89d235c1f11fdd475bcdeea0e5a29bf0822523b89f4a90a5bdc45054874456e7']:pair):helpers;
 assert.deepEqual(row.callbacks.map(c=>[c.name,c.sha256]),expected,'Changed interaction helper');
}
