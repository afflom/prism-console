// Practical J-28 holder handoff. Derives client and provider labels strictly
// from observed authorization/PKCE claims, verified Google linkedIdentities,
// and explicit non-intercepted holder confirmation — never caller labels.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {
  captureSubject,
  createEvidenceStore,
  createSessionRecorder,
  journeySpec,
  sealJourneyObservation,
  writeReviewIndex,
} from './browser-capture.mjs';
import {reviewHostedBrowser} from './hosted-browser.mjs';

const J28_ID='J-28-multi-account-oidc-and-chatgpt-mcp-auth';
const GOOGLE_ISSUER='https://accounts.google.com';
const chatgpt=JSON.parse(readFileSync(new URL('../tests/chatgpt-client.json',import.meta.url),'utf8'));
export const chatgptClient={
  clientId:chatgpt.client_id,
  redirectUri:chatgpt.redirect_uris[0],
};

export function deriveJ28Facts({origin,sessionRec,readbackRec,holderConfirmations}={}){
  const sessionObs=sessionRec.j28Observation();
  const readbackObs=readbackRec.j28Observation();
  assert.equal(sessionObs.pairs.length,2,'Action session must observe two distinct authenticated subjects');
  assert.equal(readbackObs.pairs.length,2,'Readback session must observe two distinct authenticated subjects');
  const first=sessionObs.pairs[0].subjectSha256;
  const second=sessionObs.pairs[1].subjectSha256;
  assert.notEqual(first,second,'J-28 requires two distinct subjects');
  assert.deepEqual(
    readbackObs.pairs.map(p=>p.subjectSha256),
    [first,second],
    'Clean readback subjects must match action session order',
  );

  const reasons=[];
  const authMatch=sessionObs.authorize?.clientId===chatgptClient.clientId&&
    sessionObs.authorize?.redirectUri===chatgptClient.redirectUri;
  if(!authMatch)reasons.push('authorize selector did not match pinned ChatGPT client metadata');

  const allPairs=[...sessionObs.pairs,...readbackObs.pairs];
  const allPkce=allPairs.every(p=>p.hasPkce&&
    p.clientId===chatgptClient.clientId&&
    p.redirectUri===chatgptClient.redirectUri&&
    p.aud===origin+'/mcp'&&
    p.subjectMatchesClaim);
  if(!allPkce)reasons.push('one or more MCP bearer tokens lacked matching ChatGPT PKCE claims or audience');

  const bearerHashes=allPairs.map(p=>p.bearerHash);
  const freshBearers=bearerHashes.every(h=>typeof h==='string'&&h.length===64)&&new Set(bearerHashes).size===4;
  if(!freshBearers)reasons.push('action and readback sessions did not use four distinct bearer tokens');

  const confirmed=holderConfirmations?.actionConfirmed===true&&
    holderConfirmations?.readbackConfirmed===true&&
    holderConfirmations?.interceptedRedirect===false;
  if(!confirmed)reasons.push('missing explicit non-intercepted holder confirmation for action and readback');

  const client=authMatch&&allPkce&&freshBearers&&confirmed?'ChatGPT':'disposable';

  const providers=new Map();
  for(const row of [...sessionObs.verifiedProviders,...readbackObs.verifiedProviders]){
    if(row.issuer===GOOGLE_ISSUER&&typeof row.providerSubjectSha256==='string'&&row.providerSubjectSha256.length===64){
      providers.set(row.subjectSha256,row.providerSubjectSha256);
    }
  }
  const sub1=providers.get(first),sub2=providers.get(second);
  const liveProviders=Boolean(sub1&&sub2&&sub1!==sub2);
  if(!liveProviders)reasons.push('two distinct verified Google OIDC linkedIdentities were not observed');
  const provider=liveProviders?'live':'disposable';

  return {
    facts:{client,provider,first,second,bearerSubjects:[first,second],summariesDrift:0},
    reasons,
  };
}

const defaultCheckoutRoot=fileURLToPath(new URL('../../../',import.meta.url));
export function createJ28Handoff({bundleBytes,installation,outDir,checkoutRoot=defaultCheckoutRoot}){
  const subject=captureSubject(installation);
  const origin=installation.origin;
  assert.ok(origin,'Verified installation origin required');
  const spec=journeySpec(bundleBytes,J28_ID);
  const store=createEvidenceStore(outDir,{checkoutRoot});
  const sessionRec=createSessionRecorder({bundleBytes,ledger:subject.ledger,label:'j28-action'});
  const readbackRec=createSessionRecorder({bundleBytes,ledger:subject.ledger,label:'j28-readback'});
  let phase='action';
  let activeRec=sessionRec;

  return {
    get phase(){return phase},
    sessionRec,
    readbackRec,
    async onExchange(req,res){
      if(activeRec)await activeRec.observeExchange(req,res,origin);
    },
    attachActionPage(page){
      return sessionRec.attachPage(page,origin);
    },
    observeAuthorizeSelector(page){
      assert.equal(phase,'action','Authorize selector must be observed during action phase');
      return sessionRec.observeView(page,origin,'/oauth/authorize#ksel');
    },
    beginReadback(){
      assert.equal(phase,'action','Readback can only begin once from action phase');
      assert.ok(sessionRec.evidenceForStep('/mcp#who_am_i'),'Action session lacks two distinct authenticated MCP pairs');
      phase='readback';
      activeRec=readbackRec;
    },
    async finalize({engine,holderConfirmations}={}){
      assert.equal(phase,'readback','Must complete action and readback phases before finalize');
      await sessionRec.flush();
      await readbackRec.flush();
      phase='finalized';
      activeRec=null;
      const {facts,reasons}=deriveJ28Facts({origin,sessionRec,readbackRec,holderConfirmations});
      const sealed=sealJourneyObservation({
        store,subject,spec,sessionRec,readbackRec,facts,observed:{facts},
      });
      const index=writeReviewIndex({store,subject,engine,rows:[sealed.row]});
      const report=reviewHostedBrowser({
        bytes:bundleBytes,installation,indexBytes:index.bytes,reviewPin:index.reviewPin,
        load:hash=>readFileSync(store.dir+'/'+hash+'.json'),
      });
      return {
        reviewPin:index.reviewPin,
        outDir:store.dir,
        client:facts.client,
        provider:facts.provider,
        reasons,
        observed:report.observed,
        incomplete:report.incomplete.length,
        releaseReady:report.releaseReady,
      };
    },
  };
}
