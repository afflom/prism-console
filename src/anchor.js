// The key is a deterministic, public function of the statement. A draft
// content signature conveys neither ownership nor deployment authority.
// Derive only this key here. No operator, account or publisher key is used.
async function signDraftContent(effect,complete){
 if(effect?.op!=='draft_anchor')throw Error('Missing draft signature request');
 const {framed,domain,payload}=effect;
 if(!(framed instanceof Uint8Array)||framed.length>98304||typeof payload!=='string'||!/^[0-9a-f]{64}$/.test(domain))
   throw Error('Invalid draft signing input');
 const seed=Uint8Array.from(domain.match(/../g),x=>parseInt(x,16));
 const keyBytes=new Uint8Array(48);
 keyBytes.set([0x30,0x2e,0x02,1,0,0x30,5,6,3,0x2b,0x65,0x70,4,0x22,4,0x20]);
 keyBytes.set(seed,16);
 const key=await crypto.subtle.importKey('pkcs8',keyBytes,'Ed25519',true,['sign']);
 const publicKey=b64ToBytes((await crypto.subtle.exportKey('jwk',key)).x,true);
 const signature=new Uint8Array(await crypto.subtle.sign('Ed25519',key,framed));
 const post=complete(payload,[publicKey,signature]);
 if(post?.op!=='fetch'||post.url!=='https://rekor.sigstore.dev/api/v1/log/entries'||post.method!=='POST'||!post.body)
   throw Error('Invalid draft destination');
 return post;
}
