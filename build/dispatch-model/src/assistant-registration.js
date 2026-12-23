async function registerAssistantToAccount(name,rawKey,wanted){
const {alias:other,roles}=accounts.assistants,alias=String(name||'').trim()||other,key=String(rawKey||'').trim(),role=roles.includes(wanted)?wanted:roles[0];
accountStep('key',{key});
const identity=privateIdentity(),known=structuredClone(state.userAccount?.agents);
const current=(await readOwnAccount(identity)).agents;
accountStep('roster',{identity,available:Array.isArray(current)});
const agents=[];
for(const agent of current){
if(accountIs('keepAgent',{agent,alias,key}))agents.push(agent);
else accountStep('replaceAgent',{seen:Array.isArray(known)&&known.some(row=>sameRecord(row,agent))});
}
agents.push({agentAlias:alias,agentPublicKeyRaw:key,role,revoked:false,addedAt:new Date().toISOString()});
const updated=await commitAccountUpdate({agents});
accountStep('registered',{identity,agents,receipt:updated.account});
pushNotification('account',accountText('connected',{alias,role:ROLES[role]||role}));
return updated;
}
