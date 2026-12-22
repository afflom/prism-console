import {canonical} from './canonical.mjs';

const decode=encoded=>Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');

// The bundle hash comes from an independent release review. Read its private
// checkpoint and compare Prism's generated component with a fresh assembly.
export async function reviewWorkspaceComponent(draft,compile,assembler,{reference,expectedSource,bundleSha256}){
 const receipt=/^edit-([0-9a-f]{64})@[0-9a-f]{64,128}$/.exec(reference);
 if(!receipt||!/^blake3:[0-9a-f]{64}$/.test(expectedSource)||!/^[0-9a-f]{64}$/.test(bundleSha256))
   throw Error('Expected a private revision and independent review pins');
 const saved=await draft({action:'open_revision',reference,expectedSource});
 if(saved.reference!==reference||saved.checkpointBlake3!=='blake3:'+receipt[1]||saved.checkpoint?.baseSource!==expectedSource)
   throw Error('Unexpected private workspace revision');
 const {checkpoint,checkpointBlake3}=saved;
 const rebuilt=view=>compile({action:'rebuild_workspace',context:{view,expectedSource,checkpoint,checkpointBlake3}});
 const result=await rebuilt('bundle'),bundle=result.bundle;
 if(result.generated!==true||result.checkpointBlake3!==checkpointBlake3||result.sourceBlake3!==checkpoint.resultSource||
    await sha(new TextEncoder().encode(JSON.stringify(bundle)))!==bundleSha256)throw Error('Bundle differs from the independent review');
 const asset=name=>JSON.parse(bundle.assets['/artifacts/prism-'+name+'.json'].bodyText);
 const src=asset('workspace-source'),kernel=asset('runtime-library').kernel;
 const wasm=decode(bundle.wasmBase64),descriptor=bundle.manifest.machineComponent;
 if(await sha(wasm)!==descriptor.kernelSha256)throw Error('Unexpected component kernel');
 const compiled=await assembler.component(kernel,src,wasm);
 const returned=await rebuilt('component');
 if(returned.bundleBlake3!==result.bundleBlake3||canonical(returned.machineComponent)!==canonical(descriptor)||
    typeof returned.componentBase64!=='string'||returned.componentBase64.length!==4*Math.ceil(compiled.length/3))throw Error('Component readback differs');
 const delivered=decode(returned.componentBase64);
 if(compiled.length!==descriptor.bytes||compiled.length!==delivered.length||!compiled.every((b,i)=>b===delivered[i]))
   throw Error('Component bytes differ from independent assembly');
 return {reference,bundleSha256,kernelSha256:descriptor.kernelSha256,componentSha256:await sha(compiled),componentBytes:compiled.length};
}
