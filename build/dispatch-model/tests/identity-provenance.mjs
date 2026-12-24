// Verify the source projection and both consumers independently of the
// compiler's own checks. Same-text substitutions must also be detected.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {identityPart,marker} from '../verifier/identity-browser.mjs';
const raw=readFileSync('build/identity-browser.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),'398d347aa93b5d06d0267db416c1855e2b5f94f21ad8af137a85faf676461449');
const image=JSON.parse(raw),library='/artifacts/prism-runtime-library.json',browser='/manager-app.js';
const read=path=>JSON.parse(image.assets[path].bodyText);
const source=read(sourcePath),{drivers}=read(library);
const policy=JSON.stringify(source.runtime.interop);
assert.deepEqual(identityPart(source,drivers),[policy]);
for(const replacement of [[],[marker,marker],[policy]]){
 const controller=drivers.controller.flatMap(p=>p===marker?replacement:[p]);
 assert.throws(()=>identityPart(source,{...drivers,controller}),/Missing or repeated identity policy/);
}
for(const change of [{maxAgeSeconds:0},{maxAgeSeconds:31},{audience:'https://other.example'},{observations:['local','peer']}]){
 const next=read(sourcePath);
 Object.assign(next.runtime.interop,change);
 assert.throws(()=>identityPart(next,drivers),assert.AssertionError);
}
const text=JSON.stringify(source);
const altered=text.replace('"identityPolicy":{"$get":[{"$input":"root"},"runtime","interop"]}','"identityPolicy":'+policy);
assert.throws(()=>identityPart(JSON.parse(altered),drivers),/must come from runtime.interop/);
for(const [name,before,after] of [
 ['runCrossOsUserInteropCheck','!c.revoked&&c.uri===','true&&c.uri==='],
 ['identityReceipt','end-start<=p.maxAgeSeconds','end-start<=999']
]){
 const lib=read(library),parts=lib.drivers.controller;
 const i=parts.indexOf(marker)+1;
 assert.ok(parts[i].includes(before));
 parts[i]=parts[i].replace(before,after);
 const assets={...image.assets};
 assets[library]={...assets[library],bodyText:JSON.stringify(lib)};
 assets[browser]={...assets[browser],bodyText:assets[browser].bodyText.replace(before,after)};
 assert.throws(()=>runtimeReview({...image,assets}),new RegExp('Changed identity consumer '+name));
}
console.log('Eight identity projection substitutions and two paired controller changes refused');
