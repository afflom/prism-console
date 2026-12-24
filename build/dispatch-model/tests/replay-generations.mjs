// Bind each reviewed input to exactly one four-edit successor. Both
// generation and staging check these pins before using a distribution.
import assert from 'node:assert/strict';
export const generations=Object.freeze({
 consent:Object.freeze({input:'consent-inventory',image:'505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e',
   output:'consent-successor',successor:'2c01749b5000e5d21494ef4cb479b810e802d10246f8386663a3d7c9ffafcd0c'}),
 peer:Object.freeze({input:'peer-inventory',image:'ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9',
   output:'peer-successor',successor:'ee481a58e072ccccbd32a97353abec9b388495f23e89793392750e97932ad789'}),
 compact:Object.freeze({input:'inventory-browser',image:'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90',
   output:'compact-successor',successor:'b49e4ad42f19bc89592e61a5713138e23364fb35c174c02be70caad28fa61a03'}),
 bound:Object.freeze({input:'bound-browser',image:'07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416',
   output:'bound-successor',successor:'8664246ea7d4819ac6131a976b0310ba4f9a92b5924f8d0abd35636e119aec8a'}),
 checkpoint:Object.freeze({input:'common-parent',image:'daad11ddc2f610a29ad5a5e14d082f3ef892b5777837dbcf095eaa9638c7e0c2',
   output:'parent-successor',successor:'e74acbe89dddfbf19cce04747372356ac274e6a746294095d601d2a261107895'}),
 signal:Object.freeze({input:'common-signal',image:'ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501',
   output:'signal-successor',successor:'80a3fba7351298a8776130345d8ae9c9a9fa6cd0dc178cf41dc8bca1517d3c5f'}),
 original:Object.freeze({input:'common-replay',image:'d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01',
   output:'replay-successor',successor:'f43589e531150b41273e8dda4e2fee7413e94595dab800cee11f10ee134023bd'}),
});
export function replayGeneration(image){
 const matches=Object.values(generations).filter(g=>g.image===image);
 assert.equal(matches.length,1,'Unknown or ambiguous replay generation');
 return matches[0];
}
