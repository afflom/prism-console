// The constant data of the kernel template. See docs/evidence/unused-data.md.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=x=>createHash('sha256').update(x).digest('hex');
// What stays, as [address, bytes].
export const kept=[
 [81711,1829], // nothing reads this one; the vocabulary checks use its address
 [1048678,21],[1048760,20], // two messages of the frame reader
 [1134476,4] // the first value of the context cell edge.chunk
];
// Everything else in the old template, as [from, to].
export const dropped=[[1048576,1048678],[1048699,1048760],[1048780,1049457],[1049584,1064332],[1064375,1081586],
 [1087972,1125649],[1125776,1134347],[1134413,1134475],[2097152,2161944]];
// Where the old template ends. The run-time areas are laid out from here, so the
// address stays when the text before it goes.
export const templateEnd=2161944;
const pinned='9e65f5bad7009494f8af3f7b651d2b798997ed432d0879e5ac1490ebf7375f3f';
export const oldData=data=>{assert.equal(sha(JSON.stringify(data)),pinned,'Another data template');return data};
export function keptData(data){
 return kept.map(([at,size])=>{
  const [base,text]=data.findLast(([base])=>base<=at);
  assert.ok(at+size<=base+text.length);
  return [at,text.slice(at-base,at-base+size)];
 });
}

// The smaller image serves the same two script files as its parent, byte for
// byte, so what was reviewed there is reviewed here. tests/unused-data.mjs
// compares them.
const same=new Map([['ed641a93456c5286920e74fc1592173aadc2f19239c74288f8e8b0980b4f713c','abf14aef22e6eaf77db281fe3ffb5e394ec03ab35bd0d7197e20baa97e140832']]);
export const reviewedAs=image=>same.get(image)??image;
