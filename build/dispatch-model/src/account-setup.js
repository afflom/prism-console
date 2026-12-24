function setupIs(name,facts){return journeyIs(setup.rules[name],facts);}
function setupText(name,facts){return journeyText(setup.texts[name],facts);}
function setupStep(name,facts){
 const [why,...rules]=setup.steps[name];
 requireMatch(rules.length&&journeyIs(rules,facts),journeyText(why,facts));
}
function setupOwner(){return {subject:state.issuance?.certificate?.subject,key:state.custody?.publicKeyRaw,active:privateIdentity()};}
function setupEnvelope(statement,signatureBase64,publicKeyRaw){
 return {payloadType:statement.payloadType,payloadBase64:statement.payloadBase64,signatureBase64,publicKeyRaw};
}
function setupProviders(links){return links.map(link=>setupText('provider',{link}));}
function normalizeHandleLocal(value){
 let handle=String(value||'').trim().toLowerCase();
 for(const prefix of setup.handle.prefixes)if(handle.startsWith(prefix))handle=handle.slice(prefix.length);
 return handle.split(setup.handle.end,1)[0];
}
