// Adds the reviewed evidence-signing action to #scm on the publisher's origin.
// Wrap the origin's request handler while one pinned evidence review is open.
// Serves ONLY action.mjs and the public-commitment plan.json by content digest,
// and injects one SRI-pinned script tag onto the exact pinned 1.51.0 HTML page.
// Private statement.json, request.pae, and envelope bytes are NEVER mounted on
// or served by this route; the maintainer selects them locally in-browser.
const page='ef3aa2709036c839f5449850947352c3e2add86a85c6680d178ca6fb86d6a338';
const publicPlanKeys=[
  'finalBundleSha256',
  'paeSha256',
  'parentRevision',
  'payloadType',
  'predicateType',
  'publicKeyRaw',
  'publisher',
  'reviewSubjectBlake3',
  'reviewedBundleSha256',
  'reviewer',
  'statementBytes',
  'statementSha256',
  'type',
];
const encoder=new TextEncoder(),decoder=new TextDecoder();
const bytesOf=async x=>new Uint8Array(await crypto.subtle.digest('SHA-256',x));
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');

export async function withEvidenceSigning({origin,fetch:serve,plan,action,statement,pae}){
  if(statement!==undefined||pae!==undefined)throw Error('Private statement/PAE bytes must never be mounted on the public route');
  const site=new URL(origin);
  if(site.protocol!=='https:'||site.origin!==origin)throw Error('Evidence signing requires the exact HTTPS origin');
  const parsed=JSON.parse(decoder.decode(plan));
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||parsed.type!=='prism.evidence-signing-plan.v1'){
    throw Error('Unknown evidence signing plan');
  }
  const keys=Object.keys(parsed).sort();
  if(keys.length!==publicPlanKeys.length||keys.some((k,i)=>k!==publicPlanKeys[i])){
    throw Error('Evidence signing plan may contain only public commitment fields');
  }
  const actionDigest=await bytesOf(action);
  const root='/evidence-signing/'+hex(actionDigest)+'/'+hex(await bytesOf(plan))+'/';
  const files=new Map([
    [root+'action.mjs',['text/javascript; charset=utf-8',action]],
    [root+'plan.json',['application/json',plan]],
  ]);
  const tag='<script type="module" src="'+root+'action.mjs" integrity="sha256-'+btoa(String.fromCharCode(...actionDigest))+'"></script>';
  const end='</body></html>';
  return async function(req,...rest){
    const {origin:asked,pathname,search}=new URL(req.url);
    if(asked!==origin)return new Response(null,{status:403});
    if(pathname.startsWith('/evidence-signing/')){
      const file=req.method==='GET'&&!search?files.get(pathname):undefined;
      return file
        ?new Response(file[1],{headers:{'content-type':file[0],'cache-control':'no-store','x-content-type-options':'nosniff'}})
        :new Response(null,{status:404,headers:{'cache-control':'no-store'}});
    }
    const response=await serve(req,...rest);
    if(req.method!=='GET'||!['/','/index.html'].includes(pathname)||response.status!==200)return response;
    const bytes=new Uint8Array(await response.arrayBuffer()),headers=new Headers(response.headers);
    const text=decoder.decode(bytes);
    if(hex(await bytesOf(bytes))!==page||!text.endsWith(end))return new Response(bytes,{status:200,headers});
    for(const name of ['content-length','etag','content-digest','last-modified'])headers.delete(name);
    headers.set('cache-control','no-store');
    return new Response(encoder.encode(text.slice(0,-end.length)+tag+end),{status:200,headers});
  };
}
