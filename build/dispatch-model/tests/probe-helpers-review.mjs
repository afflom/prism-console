// Independent review of browserSamples (26 open callbacks) on e78f20a3 and
// 51a56416. Clears 17 strictly pure nested lookup, canonical-digest,
// projection, and JSON-parse closures inside intentFaults, applyIntentFaults,
// and runInPrismTestnet (352 -> 335 open on e78f20a3) and keeps 9 application
// probe/orchestration callbacks open.
//   node tests/probe-helpers-review.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {classifyCallbacks,runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {openProbeHelpers,reviewedProbeHelpers} from '../verifier/probe-helpers-review.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync('build/issuer-transport.json');
assert.equal(sha(bytes),'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
const bundle=JSON.parse(bytes);
const appPath='/manager-app.js';
const appText=bundle.assets[appPath].bodyText;
const tree=parse(appText,{ecmaVersion:'latest',sourceType:'module',locations:true});
const lines=appText.split('\n');
const lineStarts=[];let acc=0;for(const l of lines){lineStarts.push(acc);acc+=l.length+1;}
const offsetOf=c=>lineStarts[c.line-1]+c.column;

// 1. Complete inventory partition on e78f20a3.
const review=runtimeReview(bundle);
const inv=classifyCallbacks(bundle);
const appMod=inv.modules.find(m=>m.path===appPath);
const row=appMod.rows.find(r=>r.entry==='browserSamples');
assert.equal(reviewedProbeHelpers.length,17);
assert.equal(openProbeHelpers.length,9);
assert.equal(review.decisions.counts.modelTargetCallbacks,335);
assert.equal(review.decisions.counts.genericCallbacks,643);

const openActual=row.callbacks.filter(c=>!c.category&&!c.reviewed)
 .map(c=>['browserSamples',c.name,c.sha256]);
assert.deepEqual(openActual,openProbeHelpers,'browserSamples open callbacks mismatch');

for(const [,name,digest,category,[holder]] of reviewedProbeHelpers){
 const node=tree.body.find(s=>(s.declaration??s).id?.name===holder);
 assert.ok(node,'Missing owner '+holder);
 const hits=row.callbacks.filter(c=>c.name===name&&c.sha256===digest&&
  offsetOf(c)>=node.start&&offsetOf(c)<node.end);
 assert.equal(hits.length,1,name+' '+digest);
 assert.equal(hits[0].kind,'library',name+' must be library');
 assert.equal(hits[0].reviewed?.category,category,name);
 assert.equal(hits[0].reviewed?.owner,holder,name);
}
const openGroup=review.decisions.modelTargets.find(g=>g.path===appPath&&g.entry==='browserSamples');
assert.deepEqual([openGroup.library,openGroup.mixed],[9,0]);

// 2. Pre-issuer isolation: none of the 17 sites are cleared on 352aa7f3.
const preBytes=readFileSync('build/combined-paths.json');
assert.equal(sha(preBytes),'352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8');
const preRow=classifyCallbacks(JSON.parse(preBytes)).modules.find(m=>m.path===appPath)
 .rows.find(r=>r.entry==='browserSamples');
for(const [,name,digest] of reviewedProbeHelpers){
 const hit=preRow.callbacks.find(c=>c.name===name&&c.sha256===digest);
 if(hit)assert.equal(hit.reviewed,undefined,'Unexpected pre-issuer clearance: '+name);
}

const cbSrc=digest=>{
 const c=row.callbacks.find(x=>x.sha256===digest);
 assert.ok(c,'Missing callback '+digest);
 const s=offsetOf(c);
 return appText.slice(s,s+c.bytes);
};

// 3. Emitted-code behavioral tests for all 17 cleared closures.
// 3a. intentFaults (6 closures).
{
 const UOR_TE=new TextEncoder();
 const canonJsonStr=x=>JSON.stringify(x);
 const releaseDigest=bytes=>sha(Buffer.from(bytes));
 const h1=new Function('UOR_TE','canonJsonStr','releaseDigest','j','return '+cbSrc('84576145c38d426a9a22309fd7601d48062a86a0b92163cefa5982380313b07e'))(UOR_TE,canonJsonStr,releaseDigest,[0,16]);
 const h2=new Function('UOR_TE','canonJsonStr','releaseDigest','j','return '+cbSrc('84576145c38d426a9a22309fd7601d48062a86a0b92163cefa5982380313b07e'))(UOR_TE,canonJsonStr,releaseDigest,[2,10]);
 const full=sha(Buffer.from('{"a":1}'));
 assert.equal(h1({a:1}),full.slice(0,16));
 assert.equal(h2({a:1}),full.slice(2,10));

 const opFilter=new Function('a','return '+cbSrc('9dd7d40a908b56281805ae1339bbb1d30f1dac5e23bd9842c6296b2b0c9befd8'))('save');
 assert.equal(opFilter({binding:{operation:'save'}}),true);
 assert.equal(opFilter({binding:{operation:'load'}}),false);

 const getBinding=new Function('return '+cbSrc('f2f740b3b28c32ff08d3de378b9ced2e849261be37d1d92a538035b3727b3afd'))();
 assert.deepEqual(getBinding({binding:{target:'btn'}}),{target:'btn'});

 const elemLookup=new Function('g','return '+cbSrc('30dbaa3b2558f0b150cd022fc3444eea7bf3e27192c12e506f2d3f3567b29123'))({elementBindings:{btn:'el-1'}});
 assert.equal(elemLookup({binding:{target:'btn'}}),'el-1');

 const prismMatch=new Function('uri','return '+cbSrc('49ac0d139d8afa3c48754941b6fd8e8a1c4b455453130fc19101dd78f083b2c5'))('uor://p1');
 assert.equal(prismMatch({prism:'uor://p1'}),true);
 assert.equal(prismMatch({prism:'uor://p2'}),false);
 assert.equal(prismMatch(null),null);

 const getJourney=new Function('return '+cbSrc('5186b757abb1d231eb719f3aeeb3b427ddcbd1281668c3b6685fa2221536b2b0'))();
 assert.equal(getJourney({journey:'J-1'}),'J-1');
}

// 3b. applyIntentFaults (7 closures).
{
 const hasMeasure=new Function('l','return '+cbSrc('abd42ba11554b417fd4525bda48777b835b0ccce0850a68f5fb58024882b63ea'))('intent');
 assert.equal(hasMeasure({probe:{checks:[['intent',1]]}}),true);
 assert.equal(hasMeasure({probe:{checks:[['other',1]]}}),false);
 assert.equal(Boolean(hasMeasure({})),false);

 const checkTag=new Function('l','return '+cbSrc('0d6d702d01e371059106bd3055c6ef65450a34e99f003623a118dda0c2cb7a1a'))('intent');
 assert.equal(checkTag(['intent',1]),true);
 assert.equal(checkTag(['other',1]),false);

 const getId=new Function('return '+cbSrc('427f46d91b62c5068c23e323999d749e6d7e443f3e4ee8755154bc36b041115f'))();
 assert.equal(getId({id:'J-2'}),'J-2');

 const getJourneys=new Function('return '+cbSrc('0c8930d3d5d2c4fb6b54e625dfca5171d7d710597648a965e813faae15cab047'))();
 assert.deepEqual(getJourneys({journeys:['J-1','J-2']}),['J-1','J-2']);

 const idEq=new Function('a','return '+cbSrc('29479d2fd86a11f585d26c1a5382c0508716a2043ddb4caf915303f23cebf0eb'))('J-2');
 assert.equal(idEq({id:'J-2'}),true);
 assert.equal(idEq({id:'J-3'}),false);

 const appliesTo=new Function('e','a','return '+cbSrc('67387e46f04510e99f75653614a363ff91f007e02be6a673c7fb1e5e3f01ca7a'))(['J-1'],'J-3');
 assert.equal(appliesTo({journeys:['J-3']}),true);
 assert.equal(appliesTo({journeys:['J-9']}),false);
 const appliesByE=new Function('e','a','return '+cbSrc('67387e46f04510e99f75653614a363ff91f007e02be6a673c7fb1e5e3f01ca7a'))(['J-3'],'J-3');
 assert.equal(appliesByE({journeys:[]}),true);

 const renderText=new Function('journeyText','k','return '+cbSrc('38e14af749b7d29f0c03c3c533dc96530d51411925561e05fced639ef27bd11c'))((t,f)=>t+':'+f.id,'ALT');
 assert.equal(renderText({id:'F1'}),'ALT:F1');
}

// 3c. runInPrismTestnet (4 closures).
{
 const parseJson=new Function('return '+cbSrc('efff043c15060f3db244c87b41271003a3be15a7e63abd8c86028e478b5eb4f7'))();
 assert.deepEqual(await parseJson({json:async()=>({ok:1})}),{ok:1});

 const b={userJourneys:[{id:'J-1',active:true,probe:false},{id:'J-2',active:false,probe:true}]};
 const pickJourneys=new Function('b','return '+cbSrc('f2dc888e5950ed4a3feb04707c02525b0f1957fb88c474846277f209b44ef9da'))(b);
 assert.deepEqual(pickJourneys('active').map(x=>x.id),['J-1']);
 assert.deepEqual(pickJourneys('probe').map(x=>x.id),['J-2']);

 const propTrue=new Function('p','return '+cbSrc('3d0c975e08e16e1c0872119683203d23f91aefed8921f605efcd2a1964b4efe2'))('probe');
 assert.equal(propTrue({probe:true}),true);
 assert.equal(propTrue({probe:false}),false);

 const isPass=new Function('return '+cbSrc('228d0070b86d3e837f0b90fb74cd69929133cde9b0cea3972f75601f319df08d'))();
 assert.equal(isPass({pass:true}),true);
 assert.equal(isPass({pass:false}),false);
}

// 4. Mutation & relocation refusal controls (17 mutations + 1 move = 18).
const bare=structuredClone(appMod.rows);
for(const r of bare)for(const c of r.callbacks)delete c.reviewed;
const check=primitiveReviewSnapshot(bundle);
let refused=0;
for(const [entry,name,digest] of reviewedProbeHelpers){
 const changed=structuredClone(bare);
 const targetRow=changed.find(r=>r.entry===entry);
 const cb=targetRow.callbacks.find(c=>c.name===name&&c.sha256===digest);
 assert.ok(cb,'Missing bare callback '+name);
 cb.sha256='0'.repeat(64);
 assert.throws(()=>check(appPath,changed,tree),/Unreviewed host helper browserSamples/);
 refused++;
}
{
 const moved=structuredClone(bare);
 const targetRow=moved.find(r=>r.entry==='browserSamples');
 const cb=targetRow.callbacks.find(c=>c.name==='h'&&c.sha256==='84576145c38d426a9a22309fd7601d48062a86a0b92163cefa5982380313b07e');
 cb.line=0;
 assert.throws(()=>check(appPath,moved,tree),/Moved host helper/);
 refused++;
}

// 5. Verify composed-review browserSites count on e78f20a3 (357 = 340 + 17).
const browserSites=appMod.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed)).length;
assert.equal(browserSites,357,'Expected 357 reviewed browser sites on e78f20a3');

console.log({
 counts:review.decisions.counts,
 cleared:reviewedProbeHelpers.length,
 open:{browserSamples:openGroup.library,total:openProbeHelpers.length},
 browserSites,
 refused
});
