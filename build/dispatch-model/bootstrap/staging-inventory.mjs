// Installs complete, ordered release-inventory enforcement into Pure-Kappa
// staging, submission, and closure services. Exported as a composable helper
// for integration builds (e.g. #8), and runnable standalone against the seed
// or a --bundle image. Run from build/dispatch-model.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';

const $in=$input=>({$input}),$get=(...g)=>({$get:g}),$ctx=name=>({$context:name});
const $eq=(a,b)=>({$equal:[a,b]}),$not=x=>({$not:x}),$all=(...a)=>({$all:a}),$any=(...a)=>({$any:a});
const $len=x=>({$length:x}),$atLeast=(a,b)=>({$atLeast:[a,b]}),$type=x=>({$type:x});
const $proj=(s,...a)=>({$project:[s,...a]}),$obs=(s,...a)=>({$observe:[s,...a]});
const $let=(b,body)=>({$let:[...b,body]}),$br=(c,t,e)=>({$branch:[c,t,e]});
const $map=(from,as,select,where=true)=>({$map:{from,as,where,select}});
const $every=(from,as,where)=>({$every:{from,as,where}});
const $some=(from,as,where)=>({$some:{from,as,where}});
const $filter=(from,as,where)=>({$filter:{from,as,where}});
const $indexBy=(from,as,key,select,where=true)=>({$indexBy:{from,as,where,key,select}});
const $keys=x=>({$keys:x}),$size=x=>({$size:x}),$item=(a,i)=>({$item:[a,i]}),$sum=(a,b)=>({$sum:[a,b]});
const $str=x=>({$join:['',x]});
const $joinAll=(arr,as)=>({$reduce:{from:arr,as,where:true,initial:'',select:{$join:[$in(as+'.current'),$in(as)]}}});
const $fail=(code,msg)=>({$transition:[{mode:'idle'},$proj('admission.failure',code,msg)]});

const BUNDLE_PATH='/kernel/uor-kernel-bundle.json';
const CHUNK_TYPE='https://uor.foundation/predicates/staged-uorc-chunk/v1';
const HEAD_TYPE='https://uor.foundation/predicates/staged-edge-kernel-head/v1';
const CLOSURE_CODE='INCOMPLETE_RELEASE_ARTIFACT_CLOSURE';

const unpackExpr=b64=>$proj('codec.unpack',{$base64Bytes:b64});
const decodeChunkText=raw=>$obs('text',$obs('encode',raw));

// Shared bundle-ordering + reassembly + manifest verification expression.
// Uses host base64 observers (copied from ledger.assemble) so str_concat runs
// over JS strings (O(1) per step) rather than quadratic WASM byte buffers.
function assembleBundleCheck(headPred,bundleByIdx,bundleCount,onOk,onBad,pfx){
  const v=n=>pfx+n;
  const kc=$get(headPred,'kernelChunks'),rt=$get(headPred,'requiredChunkTags');
  const orderOk=$all(
    $eq($len(kc),$len(rt)),
    $eq($len(kc),bundleCount),
    $atLeast(bundleCount,1),
    $every(kc,v('K'),$let([[v('B'),$get(bundleByIdx,$str($in(v('K')+'.index')))]],
      $all(
        $eq($get($in(v('B')),'t'),$get($in(v('K')),'tagSha256')),
        $eq($get($in(v('B')),'t'),$item(rt,$in(v('K')+'.index'))),
        $eq($get($in(v('B')),'h'),$get($in(v('K')),'blake3')),
        $eq($get($in(v('B')),'c'),bundleCount)))));
  const texts=$map(kc,v('T'),decodeChunkText(unpackExpr($get($get(bundleByIdx,$str($in(v('T')+'.index'))),'b'))));
  return $br($not(orderOk),onBad(CLOSURE_CODE,'Head refs incomplete/unordered'),
    $let([
      [v('S'),$joinAll(texts,v('J'))],
      [v('M'),$obs('parse',$in(v('S')))]
    ],
    $br($all(
        $eq({$join:['blake3:',{$blake3:{$utf8:$in(v('S'))}}]},$get(headPred,'kernelBundleBlake3')),
        $eq($get($in(v('M')),'manifest','sha256'),$get(headPred,'kernelSha256')),
        $eq($get($in(v('M')),'manifest','blake3'),$get(headPred,'kernelBlake3'))),
      onOk($in(v('M'))),
      onBad(CLOSURE_CODE,'Head mismatches bundle'))));
}

function rekorTableFromRows(rows,pfx){
  const v=n=>pfx+n;
  return $indexBy(
    {$flatMap:{
      from:{$flatMap:{from:rows,as:v('R'),where:true,select:$get($in(v('R')),'e')}},
      as:v('E'),where:true,
      select:$map($keys($in(v('E'))),v('I'),{i:$in(v('I')),v:$get($in(v('E')),$in(v('I')))})
    }},
    v('P'),$get($in(v('P')),'i'),$get($in(v('P')),'v'));
}

function addDep(portObj,dep){
  if(!portObj.dependencies.includes(dep))portObj.dependencies=[...portObj.dependencies,dep];
}
function addCtx(portObj,name){
  if(!portObj.context.includes(name))portObj.context=[...portObj.context,name];
}

export function installStagingInventory(source,lib,host,assetPaths=[]){
  const rules=source.runtime.services,ports=lib.kernel.functions;
  const port=name=>ports.find(row=>row.service===name);
  const digest=rule=>host.blake3Hex(Buffer.from(canonical(rule)));
  const assembleObs=port('ledger.assemble').observers;
  const textObs={encode:{...assembleObs.encode},text:{...assembleObs.text}};
  // Compact release-path check matching all 43 known bundle paths.
  const knownPaths=[...new Set([...assetPaths,BUNDLE_PATH])].sort();
  assert.ok(knownPaths.includes('/manager-app.js'),'assetPaths must include release assets');
  const prefixes=['/artifacts/','/kernel/','/media/','/catalog/','/oauth','/.well-known/'];
  const exactTop=knownPaths.filter(p=>!prefixes.some(x=>p.startsWith(x)));
  const topStr='|'+exactTop.join('|')+'|';
  const isReleasePath=(p,v)=>$let([[v,p]],$any(...prefixes.map(x=>({$prefix:[$in(v),x]})),{$contains:[topStr,{$join:['|',$in(v),'|']}]}));

  // 1. stage.head: require equal length, unique tags, and positional 1-to-1 match.
  {
    const rule=rules['stage.head'];
    let patched=0;
    (function walk(node){
      if(!node||typeof node!=='object')return;
      if(Array.isArray(node)){node.forEach(walk);return;}
      if(Array.isArray(node.$first)&&node.$first[1]==='accepted'&&node.$first[0]?.$find){
        const kc=$get($in('predicate'),'kernelChunks');
        const rt=$get($in('predicate'),'requiredChunkTags');
        node.$first[1]=$br(
          $all(
            $eq($len(kc),$len(rt)),
            $eq($size($indexBy(rt,'shT',$in('shT'),true)),$len(rt)),
            $every(kc,'shC',$eq($get($in('shC'),'tagSha256'),$item(rt,$in('shC.index'))))),
          'accepted',
          'chunks');
        patched++;
        return;
      }
      Object.values(node).forEach(walk);
    })(rule.output);
    assert.equal(patched,1,'stage.head accept branch not found');
    port('stage.head').layouts=[digest(rule)];
  }

  // 2. admission.evaluate: reject headless release assets.
  {
    const rule=rules['admission.evaluate'];
    let patched=0;
    (function walk(node){
      if(!node||typeof node!=='object')return;
      if(Array.isArray(node)){node.forEach(walk);return;}
      if(node.each?.as==='heads'&&Array.isArray(node.each.rules)){
        assert.equal(node.each.rules[0].failure?.code,CLOSURE_CODE);
        node.each.rules.splice(1,0,{
          when:$eq($len($in('heads')),0),
          rules:[{
            require:$not($some($in('staged'),'aeA',$all(
              $eq($get($in('aeA'),'kind'),'chunk'),
              isReleasePath($get($in('aeA'),'path'),'ep')))),
            failure:{
              code:CLOSURE_CODE,
              message:'Release assets require kernel-head and bundle inventory',
              prism:'release-authority'
            }
          }]
        });
        patched++;
        return;
      }
      Object.values(node).forEach(walk);
    })(rule.output);
    assert.equal(patched,1,'admission.evaluate heads rule not found');
  }

  // 3. release.checkArtifacts: reject headless release assets in closure verdict.
  {
    const rule=rules['release.checkArtifacts'];
    let patched=0;
    const target=JSON.stringify({$all:[{$equal:[{$get:[{$input:'pathItem'},'kind']},'chunk']},{$equal:[{$get:[{$input:'pathItem'},'path']},BUNDLE_PATH]}]});
    (function walk(node){
      if(!node||typeof node!=='object')return;
      if(Array.isArray(node)){node.forEach(walk);return;}
      if(node.$not?.$some&&JSON.stringify(node.$not.$some.where)===target){
        node.$not.$some.where=$all(
          $eq($get($in('pathItem'),'kind'),'chunk'),
          isReleasePath($get($in('pathItem'),'path'),'cp'));
        patched++;
        return;
      }
      Object.values(node).forEach(walk);
    })(rule.output);
    assert.equal(patched,1,'release.checkArtifacts headless bundle check not found');
    port('release.checkArtifacts').layouts=[digest(rule)];
  }

  // 4. ledger.head & ledger.closure: allow up to 512 bundle chunk tags (220+ chunks)
  // and bind chunkIndex/chunkCount when present on staged-uorc-chunk entries.
  {
    for(const name of ['ledger.head','ledger.tags','ledger.closure','ledger.coverage']){
      const rule=rules[name];
      let raised=0;
      (function walk(node){
        if(!node||typeof node!=='object')return;
        if(Array.isArray(node)){node.forEach(walk);return;}
        if(Array.isArray(node.$atLeast)&&node.$atLeast[0]===64){
          node.$atLeast[0]=512;
          raised++;
          return;
        }
        Object.values(node).forEach(walk);
      })(rule.output);
      assert.equal(raised,1,`${name} 64-tag bound not found`);
      port(name).layouts=[digest(rule)];
    }
    const lc=rules['ledger.closure'];
    let bound=0;
    (function walk(node){
      if(!node||typeof node!=='object')return;
      if(Array.isArray(node)){node.forEach(walk);return;}
      if(Array.isArray(node.$all)&&node.$all.some(x=>JSON.stringify(x).includes('"staged-uorc-chunk"'))){
        const pred=$get($in('proof'),'stmt','predicate');
        node.$all.push(
          $any($not({$present:$get(pred,'chunkIndex')}),$eq($get(pred,'chunkIndex'),$in('group.index'))),
          $any($not({$present:$get(pred,'chunkCount')}),$eq($get(pred,'chunkCount'),$len($get($ctx('releaseState'),'reqTags')))));
        bound++;
        return;
      }
      Object.values(node).forEach(walk);
    })(lc.output);
    assert.equal(bound,1,'ledger.closure staged-uorc-chunk arm not found');
    port('ledger.closure').layouts=[digest(lc)];
  }

  // 5. admission.anchors (phases 41, 69 & 70): SINGLE shared Rekor + bundle + inventory check.
  {
    const link=port('admission.anchors'),rule=rules['admission.anchors'];
    addDep(link,'codec.unpack');
    addDep(link,'release.artifactVerdict');
    addCtx(link,'pendingProof');
    addCtx(link,'pendingRelease');
    link.observers={...link.observers,...textObs};
    link.changes={
      ...link.changes,
      pendingProof:['handle',1462500],
      pendingRelease:['handle',1462184]
    };

    // Unified single-pass record projection for all three phases (41, 69, 70).
    const srcList=$br($in('isHd'),
      $map($keys($in('tb')),'hk',{w:$get($in('tb'),$in('hk'))}),
      $map($in('req'),'q',{w:$get($in('tb'),$get($in('q'),'artifactUuid')),q:$in('q')}));
    const recAll=$map(srcList,'rx',$let([
      ['w',$get($in('rx'),'w')],
      ['q',$get($in('rx'),'q')],
      ['sg',$get({$base64Json:$get($in('w'),'body')},'spec','content','envelope','signatures',0,'sig')],
      ['s',{$base64Json:$get($in('w'),'attestation','data')}],
      ['d',$get($in('s'),'predicate')]
    ],{
      k:$br($in('isHd'),'chunk',$get($in('q'),'kind')),
      t:$br($in('isHd'),$get($in('s'),'subject',0,'digest','sha256'),$get($in('q'),'tagSha256')),
      p:$get($in('d'),'path'),h:$get($in('d'),'blake3'),
      i:$get($in('d'),'chunkIndex'),c:$get($in('d'),'chunkCount'),
      b:$get($in('d'),'uorcChunkBase64'),d:$in('d'),
      ok:$all($atLeast($len($in('sg')),1),
        $br($in('isHd'),
          $all($eq($get($in('s'),'predicateType'),CHUNK_TYPE),$eq($get($in('d'),'path'),BUNDLE_PATH)),
          $br($eq($get($in('q'),'kind'),'kernel-head'),
            $all($eq($get($in('d'),'kernelSha256'),$get($in('q'),'sha256')),$eq($get($in('d'),'kernelBlake3'),$get($in('q'),'blake3'))),
            $all($eq($get($in('d'),'blake3'),$get($in('q'),'blake3')),$eq($get($in('d'),'path'),$get($in('q'),'path'))))))
    }));

    const invErr=$let([
      ['rs',recAll],
      ['ch',$filter($in('rs'),'rc',$br($in('isHd'),$get($in('rc'),'ok'),$eq($get($in('rc'),'k'),'chunk')))],
      ['bp',$filter($in('ch'),'rb',$eq($get($in('rb'),'p'),BUNDLE_PATH))],
      ['bi',$indexBy($in('bp'),'bx',$str($get($in('bx'),'i')),$in('bx'))],
      ['hd',$br($in('isHd'),[],$filter($in('rs'),'rh',$eq($get($in('rh'),'k'),'kernel-head')))],
      ['ps',$br($in('isHd'),[],$keys($indexBy($in('ch'),'cp',$get($in('cp'),'p'),true)))],
      ['pe',$br($in('isHd'),{$absent:true},
        $br($not($all(
            $eq($size($indexBy($in('req'),'qu',$get($in('qu'),'artifactUuid'),true)),$len($in('req'))),
            $every($in('rs'),'rv',$get($in('rv'),'ok')))),
          'Invalid anchor',
          $br($not($every($in('ps'),'pk',$let([
              ['g',$filter($in('ch'),'gf',$eq($get($in('gf'),'p'),$in('pk')))],
              ['n',$get($item($in('g'),0),'c')]
            ],$all($atLeast($in('n'),1),$eq($len($in('g')),$in('n')),
              $every($in('g'),'gn',$eq($get($in('gn'),'c'),$in('n'))),
              $eq($size($indexBy($in('g'),'gi',$str($get($in('gi'),'i')),true)),$in('n')))))),
            'Missing chunk',
            $br($eq($len($in('hd')),0),
              $br($some($in('ch'),'cr',isReleasePath($get($in('cr'),'p'),'ap')),'Head required','OK'),
              $br($not($eq($len($in('hd')),1)),'One head required',{$absent:true})))))]
    ],$br({$present:$in('pe')},
      $br($eq($in('pe'),'OK'),{$absent:true},$in('pe')),
      assembleBundleCheck(
        $br($in('isHd'),$in('req'),$get($item($in('hd'),0),'d')),
        $in('bi'),
        $br($in('isHd'),$len($get($in('req'),'kernelChunks')),$len($in('bp'))),
        m=>$br($in('isHd'),{$absent:true},
          $let([['as',$get(m,'assets')],['ak',$keys($in('as'))]],
            $br($not($all(
                $eq($len($in('ps')),$sum($len($in('ak')),1)),
                $every($in('ak'),'k1',$let([
                  ['wt',$get($in('as'),$in('k1'))],
                  ['ap',$filter($in('ch'),'ca',$eq($get($in('ca'),'p'),$in('k1')))],
                  ['by',$indexBy($in('ap'),'ax',$str($get($in('ax'),'i')),unpackExpr($get($in('ax'),'b')))]
                ],$all($atLeast($len($in('ap')),1),
                  $br($eq($type($get($in('wt'),'bodyText')),'text'),
                    $eq({$blake3:{$utf8:$joinAll($map($in('ap'),'ao',decodeChunkText($get($in('by'),$str($in('ao.index'))))),'tj')}},
                        {$blake3:{$utf8:$get($in('wt'),'bodyText')}}),
                    $eq({$blake3:$joinAll($map($in('ap'),'a2',$get($in('by'),$str($in('a2.index')))),'r2')},
                        {$blake3:{$base64Bytes:$get($in('wt'),'bodyBase64')}}))))))),
              'Asset mismatch',{$absent:true}))),
        (_,msg)=>msg,'ib')));

    const finish=$let([['ie',invErr]],
      $br($in('isCl'),
        $proj('release.artifactVerdict',{ok:$not({$present:$in('ie')})},$in('pf'),$in('rq')),
        $br({$present:$in('ie')},
          $proj('admission.failure',CLOSURE_CODE,$in('ie')),
          $obs('invalidate',$obs('route',$ctx('incoming'))))));

    rule.output=$let([
      ['pf',$ctx('pendingProof')],
      ['rq',$ctx('pendingRelease')],
      ['isCl',{$present:$in('pf')}],
      ['req',$br($in('isCl'),$get($in('pf'),'ledger'),$ctx('requestedArtifacts'))],
      ['isHd',$all($not($in('isCl')),$eq($type($in('req')),'object'))]
    ],{$transition:[
      {mode:'idle',pendingProof:{$absent:true},pendingRelease:{$absent:true}},
      $br($not($all($eq($type($get($in('reply'),'results')),'array'),$atLeast($len($get($in('reply'),'results')),1))),
        $br($in('isCl'),$proj('release.artifactVerdict',{ok:false},$in('pf'),$in('rq')),
          $proj('admission.failure','OUT_OF_BAND_STAGING_FORBIDDEN','Active Rekor empty results')),
        $let([
          ['rows',$map($get($in('reply'),'results'),'arS',$br(
            $all($eq({$integer:$get($in('arS'),'ok')},1),$eq($get($in('arS'),'status'),200)),
            $let([['arA',$obs('parse',$get($in('arS'),'bodyText'))]],
              $br($eq($type($in('arA')),'array'),{e:$in('arA')},{x:'Malformed Rekor array'})),
            {x:'Rekor retrieve failed'}))],
          ['bad',{$find:{from:$in('rows'),as:'ab',where:{$present:$get($in('ab'),'x')},select:$get($in('ab'),'x')}}]
        ],$br({$present:$in('bad')},
          $br($in('isCl'),$proj('release.artifactVerdict',{ok:false},$in('pf'),$in('rq')),
            $proj('admission.failure','OUT_OF_BAND_STAGING_FORBIDDEN',$in('bad'))),
          $br($all($not($in('isCl')),$not($in('isHd')),$not($all($eq($type($in('req')),'array'),$atLeast($len($in('req')),1),$eq($len($in('req')),$ctx('expectedArtifacts'))))),
            $proj('admission.failure','OUT_OF_BAND_STAGING_FORBIDDEN','Staged audit list mismatch'),
            $let([
              ['tb',rekorTableFromRows($in('rows'),'it')],
              ['fl',$br($any($in('isCl'),$in('isHd')),{$absent:true},{$find:{from:$map($in('req'),'pt',$proj('admission.anchor',$in('pt'),$get($in('tb'),$get($in('pt'),'artifactUuid')))),as:'fa',where:{$present:$in('fa')},select:$in('fa')}})]
            ],$br({$present:$in('fl')},$in('fl'),finish))))))]});
    link.layouts=[digest(rule)];
  }

  // 6. admission.proof (phases 1 & 68) + edge.resume routing.
  {
    const proofPort=port('admission.proof'),proofRule=rules['admission.proof'];
    addDep(proofPort,'ledger.find');
    addDep(proofPort,'ledger.retrieveEntries');
    addCtx(proofPort,'requestedArtifacts');
    proofPort.changes={
      ...proofPort.changes,
      mode:{...proofPort.changes.mode,headIndex:68,headVerify:69}
    };

    let phase1=0;
    (function walk(node){
      if(!node||typeof node!=='object')return;
      if(Array.isArray(node)){node.forEach(walk);return;}
      if(node.$let?.[0]?.[0]==='verdict'&&node.$let[0][1]?.$observe?.[0]==='stage'){
        const br=node.$let[1].$branch;
        assert.ok(Array.isArray(br)&&br.length===3);
        const origOk=br[2];
        const reqTags=$get($in('payload'),'predicate','requiredChunkTags');
        br[2]=$br(
          $eq($get($in('payload'),'predicateType'),HEAD_TYPE),
          {$transition:[
            {staged:$get($in('payload'),'predicate'),mode:'headIndex'},
            $proj('transport.batch',$map(reqTags,'hiTag',$proj('ledger.find',$in('hiTag'))))
          ]},
          origOk);
        phase1++;
        return;
      }
      Object.values(node).forEach(walk);
    })(proofRule.output);
    assert.equal(phase1,1,'admission.proof phase 1 branch not found');

    const phase68=$let([
      ['hd68',$ctx('requestedArtifacts')],
      ['tg68',$get($in('hd68'),'requiredChunkTags')],
      ['rs68',$get($in('reply'),'results')]
    ],$br(
      $not($all($eq($type($in('rs68')),'array'),$eq($len($in('rs68')),$len($in('tg68'))))),
      $fail(CLOSURE_CODE,'Head index incomplete'),
      $let([
        ['ls68',$map($in('rs68'),'r68',$br(
          $all($eq({$integer:$get($in('r68'),'ok')},1),$eq($get($in('r68'),'status'),200)),
          $let([['id68',$obs('parse',$get($in('r68'),'bodyText'))]],
            $br($all($eq($type($in('id68')),'array'),$atLeast($len($in('id68')),1)),{i:$in('id68')},{x:1})),
          {x:1}))]
      ],$br($some($in('ls68'),'x68',{$present:$get($in('x68'),'x')}),
        $fail(CLOSURE_CODE,'Head refs missing bundle part'),
        {$transition:[
          {mode:'headVerify'},
          $proj('transport.batch',$proj('ledger.retrieveEntries',$keys($indexBy({$flatMap:{from:$in('ls68'),as:'y68',where:true,select:$get($in('y68'),'i')}},'u68',$in('u68'),true))))
        ]}))));

    proofRule.output=$br($eq($in('phase'),68),phase68,proofRule.output);
    proofPort.layouts=[digest(proofRule)];

    // Route phase 68 -> admission.proof; phases 41, 69, 70 -> admission.anchors;
    // trigger phase 70 from phase 67 when candidate carries sealed staged artifacts.
    const edgePort=port('edge.resume'),edgeRule=rules['edge.resume'];
    addDep(edgePort,'transport.batch');
    addDep(edgePort,'ledger.retrieveEntries');
    let routedProof=0,routedAnchors=0,patched67=0;
    (function walk(node){
      if(!node||typeof node!=='object')return;
      if(Array.isArray(node)){node.forEach(walk);return;}
      if(Array.isArray(node.$branch)&&node.$branch.length===3){
        const c=node.$branch[0];
        if(c.$any&&JSON.stringify(c).includes('{"$equal":[{"$input":"phase"},5]}')){
          c.$any=[...c.$any,$eq($in('phase'),68)];
          routedProof++;
        }
        if(JSON.stringify(c)===JSON.stringify($eq($in('phase'),41))){
          node.$branch[0]=$any($eq($in('phase'),41),$eq($in('phase'),69),$eq($in('phase'),70));
          routedAnchors++;
        }
        if(JSON.stringify(c)===JSON.stringify($eq($in('phase'),67))){
          const body=node.$branch[1][0].$let;
          const origTrans=body[2];
          body[2]=$br(
            $all(
              $eq($get($in('reply'),'ok'),true),
              $some($get($in('proof'),'ledger'),'clPt',{$present:$get($in('clPt'),'admissionSealSha256')})),
            {$transition:[
              {mode:'closureVerify'},
              $proj('transport.batch',$proj('ledger.retrieveEntries',$map($get($in('proof'),'ledger'),'clId',$get($in('clId'),'artifactUuid'))))
            ]},
            origTrans);
          patched67++;
        }
        walk(node.$branch[1]);
        walk(node.$branch[2]);
        return;
      }
      Object.values(node).forEach(walk);
    })(edgeRule.output);
    assert.equal(routedProof,1,'edge.resume admission.proof phase arm not found');
    assert.equal(routedAnchors,1,'edge.resume admission.anchors phase arm not found');
    assert.equal(patched67,1,'edge.resume phase 67 arm not found');
    edgePort.changes={...edgePort.changes,mode:{...edgePort.changes.mode,closureVerify:70}};
    edgePort.layouts=[digest(edgeRule)];
  }
}

if(import.meta.main){
  const opt=name=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1];};
  const inPath=opt('--bundle')??'build/handoff-files-seed.json';
  const outPath=opt('--out')??'build/staging-inventory.json';
  const raw=readFileSync(inPath);
  const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
  const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
  const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
  const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
  const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
  const pack=value=>Buffer.from(JSON.stringify(value));
  installStagingInventory(source,lib,host,Object.keys(base.assets));
  source.library='blake3:'+host.blake3Hex(pack(lib));
  assets.set(sourcePath,{body:pack(source)});
  assets.set(library,{body:pack(lib)});
  const run=await boot(host,wasmBytes,assets);
  const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.ok(!result.isError,JSON.stringify(result.structuredContent).slice(0,800));
  const bundle=pack(result.structuredContent.bundle);
  console.log(outPath,bundle.length,sha(bundle),'headroom='+(8388608-bundle.length));
  assert.ok(bundle.length<8388608,`bundle exceeds 8MiB limit: ${bundle.length}`);
  writeFileSync(outPath,bundle);
}
