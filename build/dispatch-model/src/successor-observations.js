function successorObservations(bundle,reply,policy){
 const read=path=>JSON.parse(bundle.assets[path].bodyText);
 const t=read(policy.transcript),w=read(policy.witness),observer=read(policy.observer);
 const matches=(left,right)=>canonJsonStr(left)===canonJsonStr(right);
 const digest=value=>releaseDigest(UOR_TE.encode(canonJsonStr(value)));
 const passed=row=>row.positivePassed===true&&row.negativePassed===true;
 const groups=t.advertisedCapabilities,checks=t.capabilityChecks;
 const advertised=Object.fromEntries(Object.entries(groups).map(([key,rows])=>[key,rows.map(row=>row.capability)]));
 const capabilityBijectionVerified=t.kernelSha256===bundle.manifest.sha256&&t.allChecksPassed===true&&
   digest(advertised)===policy.advertised&&Object.values(groups).flat().every(passed)&&
   t.checkDefinitionsDigest===policy.definitions&&checks.every(passed)&&
   digest(checks.map(row=>({id:row.id,ruleDigest:row.definitionDigest})))===policy.definitions;
 const antiMockVerified=t.realMcpSdkClient===true&&t.mockTransportOnly===false&&t.selfCimdOnly===false&&
   t.zeroClockOnly===false&&t.skipNegativeTests===false&&t.negativeTestsFailed===0&&
   Number.isSafeInteger(t.negativeTestsPassed)&&t.negativeTestsPassed>=policy.minimumNegatives;
 const schema=observer.cloudEventsSchema,event=reply.cloudEvent;
 const observerPatternActive=w.kernelSha256===bundle.manifest.sha256&&observer.modelKappa===policy.observerKappa&&
   w.observerModelKappa===observer.modelKappa&&t.observerModelKappa===observer.modelKappa&&
   w.verifications.some(row=>row.standardId===schema.otelStandard&&row.artifactPath===policy.observer&&
     row.conformance==='full'&&row.failedChecks===0&&row.passedChecks>0&&row.negativeChecks>0)&&
   event?.specversion===schema.specversion&&event.type===schema.type&&event.source===policy.source&&
   event.datacontenttype==='application/json'&&event.id==='uor-testnet-'+reply.specVersion+'-'+reply.batteryRevision.slice(7,23)&&
   schema.requiredFields.every(key=>Object.hasOwn(event,key))&&
   policy.eventFields.every(key=>reply[key]!==undefined&&matches(event.data[key],reply[key]));
 requireMatch(capabilityBijectionVerified&&antiMockVerified&&observerPatternActive,policy.message);
 return {capabilityBijectionVerified,antiMockVerified,observerPatternActive};
}
