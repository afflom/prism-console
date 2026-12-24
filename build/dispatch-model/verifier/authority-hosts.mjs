import {grantPolicy} from './grant-policy.mjs';
import {projectionReview} from './edge-dispatch.mjs';
// Exact application code on the measured profiles. An identity match
// preserves the inventory only. These are still model targets.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {helpers as pageHelpers,guard as pageGuard,rules as pageRules,sections,uiRules,uiGuard,grantUiGuard,sharedExchangeGuard,uiHelpers,uiFormHelpers,exchangeRules,exchangeGuard,exchangeHelpers} from './issuer-pages.mjs';
const pin=object=>createHash('sha256').update(canonical(object)).digest('hex');
const controlsDigest='9195ca7f1486317b072ee502eba43fcc82c3147b43625aab8f829c80d4c136f4';
const measured={
 "DirectoryUnavailable": "f6e2d3e18fb8c9a54b4900adc2d08f877224ab49c1ad8d321b2e879320117227",
 "readDirectory": "b5ab9404728fae6b7308b0f4100fb1ad628d4431fbe1d7f1b9c7260e21ea4abd",
 "directoryEffect": "af1550b0b3bcf6d6cd90f2c69ba32e21817a051f4d01f24e5c8f98ff68b09cde",
 "acceptsGrantee": "2ef1803d2de4f316c0820440ed7d5ba29c72d0a90e6dc796cfd75a2807553c51",
 "oidcJson": "2ebd855c00c30bbb59eb514b74cce4cfd03b8bead58c93f12ab8ede000a7826f",
 "issuerDecode": "0322452c7f8b5138020b443f020a43f8b90e72cbcf8e5a466c4cbbc7dbf51442",
 "issuerClient": "fc5970f5acdb6fc97878ac9a1e3defa3056e7880c58b450bd088c266b2daaa49",
 "issuerForm": "c79cdbce97524b446462b3c1b18fe64c5981cad8451fa83ed274ecfc417b5856",
 "issuerKeys": "c1316af1cc13de6ff55f2f075c5b2a1cbc181d4c413c5424fe37c432a51f5bc3",
 "issuerSign": "074334ab48c74356821aa07b1a63587c7ce41b17d80b262febd9070af1239aad",
 "issuerUserInfo": "c2fb4b6a7a915174d9762ffba0df48ef012d6e564de286033c25cb82901a26a2",
 "redeemIdentityCode": "08b1fc149e086bd708a709ee15d073cdab82a34c6f8f001550bd72f48653a799",
 "exchangeIdentityCode": "137b82a72f657b5bd030fb6afcec5e9ab0c42e7a9fee96f51896e0008f0b0d4a",
 "browserConsent": "edaeecf2dc7146cd4ebc17aab32804a8ad631116493ed3db6f843cfa958353fb",
 "consentDocument": "e86e4bb6f68161ad29eba6a200739d46169583aeaa6395a03473dd7467301d4c",
 "identityRequest": "b82adf832b8c1ef84175a961fc215b66e15ea708aba6d41afeb83129aa907362",
 "runConsentDialog": "38c1878239de38bf0ce6a7c64612c892cf3ecf0387b2d63b8f5034b29319d5ca",
 "renderConsent": "0221422c86e672faa208af373e9c25140ed5fef58225a61c770d0a0feaeff5ab",
 "transactGrant": "65665d73cd8f32c22d82f95db0255cc78e874c8fae26e554ed5ea5e73ebf3fbf",
 "openGrant": "fe9c8176598228bfa1aab3473206b9a1260dd1cf145d9402a2ed2c6d5dd79b32",
 "finishGrant": "3545c9dd628427500fc9ab662bd8034b85a8851d15f6f16cb87ab231de009bd9",
 "projectionActor": "fc9397a5f6b901b6fc92d2e7efc3d62351cf84576bc7cb23971c5ea18ba235bd",
 "projectionBytes": "e01b0c9d8f1fc634bb0afba1739af1a9c370c2db8287e8bb1bd02e624e13170e",
 "projectionRequest": "17ae07dc1399ebdddd316b422180fd4be1ff9d669d798b6835f4a49026cfa2b2"
};
export function verifyAuthorityHosts(bundle,tree,text){
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const controls=Object.hasOwn(source.runtime.directory??{},'legacyClaimsEnabled');
 if(!controls&&!Object.hasOwn(source.runtime.directory??{},'subjectPattern')&&!source.models?.['/artifacts/console-ui-model.json']?.configuration?.accountProfile)return;
 const pending=new Map(Object.entries(measured));
 if(controls)pending.set('readDirectory',controlsDigest);
 const issuer=source.runtime.issuer;
 if(Object.hasOwn(issuer??{},'requests')){
   assert.equal(pin(issuer.requests),'6e514666efd5655568d7c79508e70c0f50fe4449238fc5d4ee79d0a073fb3e3f','Unreviewed issuer requests');
   const checks=source.runtime.services['compiler.edgeHost'].output.checks.filter(c=>c.error==='INVALID_ISSUER_POLICY');
   // The pages and grant rules, see issuer-pages.md. All three or none.
   const paged=sections.filter(name=>Object.hasOwn(issuer,name)).length;
   const session=Object.hasOwn(issuer.grants??{},'session');
   const hasUi=Object.hasOwn(issuer,'ui');
   const hasExchange=Object.hasOwn(issuer,'exchange');
   assert.ok([0,sections.length].includes(paged),'Incomplete issuer pages');
   if(hasUi){assert.equal(paged,sections.length,'Incomplete issuer pages');assert.equal(pin(issuer.ui),uiRules,'Unreviewed issuer ui');}
   if(hasExchange){assert.equal(paged,sections.length,'Incomplete issuer pages');assert.equal(pin(issuer.exchange),exchangeRules,'Unreviewed issuer exchange');}
   if(paged)assert.equal(pin(Object.fromEntries(sections.map(name=>[name,issuer[name]]))),session?grantPolicy.rules:pageRules,'Unreviewed issuer pages');
   if(hasExchange)assert.equal(hasUi,session,'Unsupported issuer exchange composition');
   const expectedGuard=hasExchange?(hasUi?sharedExchangeGuard:exchangeGuard)
     :hasUi?(session?grantUiGuard:uiGuard)
     :session?grantPolicy.guard:paged?pageGuard:'f0aeb5a1fa69ecd8dd5aede15d5afe3e8bcdd5fea93c909ad4b247fa7bad9f2c';
   assert.equal(pin(checks),expectedGuard,'Changed issuer compiler guard');
   const declarations=tree.body.filter(n=>n.declarations?.[0]?.id?.name==='ISSUER');
   assert.equal(declarations.length,1);
   const [node]=declarations;
   assert.equal(text.slice(node.start,node.end),'const ISSUER='+JSON.stringify(issuer)+';','Wrong issuer projection');
   pending.set('issuerClient','34074c99c2791514d9cdcf58576cfaa6e3ab36ae4f903b696bc6e9bff37d64af');
   pending.set('issuerForm','8d11cfb01c08107049ad8939bbf9e50e9bde81cad1a2cc1027363e04d4794919');
   if(text.includes('.scope!==ISSUER.discovery.scopes_supported[0]')){
     pending.set('issuerUserInfo','bac6df51c867e3a62bf5842d28c3537fab6f34584332b698a154a3124b28ef72');
     pending.set('exchangeIdentityCode','04356240c99e222759215cad40a13ba35be07269ed3dc544371796728d2aceda');
     pending.set('consentDocument','126631a2cec2804f342dd0688b4472b904f0286cae4d5364360d87483f7fe4dc');
   }else{
     pending.set('issuerUserInfo','6d15ea7a9cf70c45daac1971b59abc3a79de7d7577cee04670f8b45fcc276e35');
     pending.set('exchangeIdentityCode','2f771dc9aab963fa54d807f322e9fe0bb257983cea069a7ea74e139218ef0cb8');
     pending.set('consentDocument','18452a1291b9ce40955a46de8d777ba74f29e8745877e8e85e7777a7b8ef4aec');
   }
   if(paged)for(const [name,digest] of pageHelpers)pending.set(name,digest);
   if(session)for(const [name,digest] of Object.entries(grantPolicy.helpers))pending.set(name,digest);
   if(hasUi)for(const [name,digest] of (text.includes('issuerText(s.keyField)')?uiFormHelpers:uiHelpers))pending.set(name,digest);
   if(hasExchange)for(const [name,digest] of exchangeHelpers)pending.set(name,digest);
 }
 const peer=source.runtime.interop;
 const address=Object.hasOwn(peer??{},'peerAddress');
 const exchange=Object.hasOwn(peer??{},'exchange');
 if(address||Object.hasOwn(peer??{},'peerPattern')){
   const checks=source.runtime.services['compiler.edgeHost'].output.checks.filter(c=>c.error==='INVALID_INTEROP_POLICY');
   assert.equal(pin(checks),exchange?
     '6474ec3af5eac99433b036013264a3b212ba958cb5bed85ed3d31ab321460587':Object.hasOwn(peer,'decisions')?
     'dd59e7fe4178bd542949c8fca33f49edc8dac73db14dd70ded1d01cbe073e0bd':address?'8f9cd7441c40f4d667ed0e95145d8afa3f98aabf144899573fff12186c9bd2c8':'38c9ea46f178886ce0add6104efe0b373df09863cd3bcfcf5717b3f781aca3c7','Changed peer compiler guard');
   const declarations=tree.body.filter(n=>n.declarations?.[0]?.id?.name==='INTEROP');
   assert.equal(declarations.length,1);
   const [node]=declarations;
   assert.equal(text.slice(node.start,node.end),'const INTEROP='+JSON.stringify(peer)+';','Wrong peer projection');
   pending.set('projectionActor','d8d1ca8a94e87677b2c031e4e1bfefc1cb7e6677cfc1638c9022e01cdf98eb73');
   if(address)pending.set('peerAddress','a006107ac4aa64a3c07f43e05a7edd4565cd89e458c3cab258fba1c9347de5fb');
   pending.set('projectionRequest',address?'b165e184033a8ac840a8c5abc0177f0d2a7ec396a564a981b6e6f81a76709395':'9e7aa361885a05b05647caf4911f8ca6f22bb3bac8a303c2596b897b01f21349');
   // One set of rules for the worker and the page. See identity-exchange.md.
   if(exchange)for(const [name,digest] of Object.entries({
     exchangeFacts:'db8720b4bda4a07c8e3cbed7f0e81acdf3932a014424f65b3b27bc434a3384d1',
     spelled:'3118cece788792ae751c09d7a64088055b459f8c1a5f028a5f7f1b4ec8e341df',
     elsewhere:'8205f57ee40a96a82da5399629d225cdbeb5c9a92a01ab1b75c9355493aa3283',
     projectionActor:'ab3e87e6b14c11c4d6f4d470deec1e1534ebc63f13b971756c4888fa09ea5e92',
     projectionRequest:'74299676fd597c1a19f2cc286f622517c23b8a26461ada1e5fb8ddad390dcdac',
     directoryValue:'39dcbd46b2ed5c79aabda968533349c4ccc36e031ba22521576474631d2bd3c7'
   }))pending.set(name,digest);
   if(exchange&&source.runtime.edgeDispatch?.review?.projection)
    for(const name of ['projectionActor','projectionRequest'])pending.set(name,projectionReview.helpers[name]);
 }
 const policy=source.runtime.directory;
 if(Object.hasOwn(policy??{},'subjectPattern')){
   const {legacyClaimsEnabled,grants}=policy,decisions=Object.hasOwn(policy,'decisions');
   assert.ok([0,1].includes(legacyClaimsEnabled)&&['stream','disabled'].includes(grants.wildcard));
   const normalized={...policy,legacyClaimsEnabled:1,grants:{...grants,wildcard:'stream'}};
   assert.equal(pin(normalized),decisions?
     'f1edd74a960eb820f275627b517676ff939f0f25724802bfc932f67a0afcbf08':'f1de9d5a767879613543ff59086ff96d45596119bf6105f2c9b8a3a01c830a66','Unreviewed directory rules');
   const checks=source.runtime.services['compiler.edgeHost'].output.checks.filter(c=>c.error==='INVALID_DIRECTORY_POLICY');
   assert.equal(checks.length,1);
   assert.equal(pin(checks[0]),decisions?
     '976107c0e2e84f34d25f1648f722efe3db4e5cc9b9c7828f3f582b5eda72cf91':'fe6cb48639c7cf99881f883d738641f4621b6643af52cece6f82f5ecedfc09fe','Changed directory check');
   const projection=tree.body.find(n=>n.declarations?.[0]?.id?.name==='PRIVATE_DIRECTORY');
   assert.ok(projection&&text.slice(projection.start,projection.end)==='const PRIVATE_DIRECTORY='+JSON.stringify(policy)+';','Wrong directory projection');
   if(decisions){
     pending.set('directoryValue','39dcbd46b2ed5c79aabda968533349c4ccc36e031ba22521576474631d2bd3c7');
     pending.set('directoryMatches','0cd18e81baae0418bcd4c2f085ffb3d85ed5d011c69e6238c5c8f0b397a329df');
     pending.set('directoryFields','3c48a74e2275d5c33a21767f9de973676528f1b8d0d6103d5b0257cbfca89823');
     pending.set('readDirectory','a326fa23418cf5a1547c0147199811332db393098a5f90112e841bc6acd3a346');
     pending.set('acceptsGrantee','901a5f54ee3165c8f721771c69095586abb231442c7f9184aa11e54983c9e25d');
   }else{
     pending.set('readDirectory','fb4f1ad240f390a8e7b096505ad66f3862c5be11250e7e38ca985734648dee0e');
     pending.set('acceptsGrantee','425058d86047334473176ed982366b60a4e5ec0ec4fe46c447db580b099c3eef');
   }
 }
 for(const statement of tree.body){
   const n=statement.declaration??statement;
   const name=n.id?.name??n.declarations?.[0]?.id?.name;
   if(!pending.has(name))continue;
   const digest=createHash('sha256').update(text.slice(n.start,n.end)).digest('hex');
   assert.equal(digest,pending.get(name),'Changed authority host '+name);
   pending.delete(name);
 }
 assert.equal(pending.size,0,'Missing authority host '+[...pending.keys()].join(','));
}
