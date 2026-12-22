// Construct a synthetic transcript for the in-memory hosted review test.
import {sha} from '../verifier/hosted-browser.mjs';
export function providerInputs(record,journeyReceipt){
 const owner=sha('owner'),providerSubject=sha('google'),contact=sha('unproved');
 const base={owner,providerSubject,issuer:'https://accounts.google.com',
   ledgerHeader:record.subject.ledger.ledgerSha256};
 const first={...base,browser:record.session.id,session:record.facts.linkedSession,
   proof:sha('proof A'),attempt:sha('first')};
 const other={...base,browser:sha('browser B'),unverifiedContact:contact};
 const refusal={status:401,reason:'Google account link was revoked or is not verified'};
 return {type:'prism.provider-recovery.v1',subject:record.subject,journeyReceipt,owner,providerSubject,contact,
   events:[
     {...first,action:'provider-login',status:200,trace:sha('login')},
     {...other,action:'recover',verified:1,providerLinked:true,trace:sha('recover')},
     {...other,action:'unlink',verified:0,providerLinked:false,ownerAuthenticated:true,trace:sha('unlink')},
     {...first,action:'existing-mcp',...refusal,trace:sha('existing')},
     {...base,action:'fresh-login',browser:sha('browser C'),session:sha('new session'),
       proof:sha('proof B'),attempt:sha('second'),...refusal,trace:sha('fresh')}
   ]};
}
