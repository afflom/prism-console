// The two reader names are authored here, never installed in the compiler.
export const seed='d5eb6aa4c2063da731678088f58134ba3b5c4f2010c7f7ddbb7937484f825ef3';
export const edits=[['EncodedAsset','bodyBase64'],['TextAsset','bodyText']].map(([name,field])=>({
 op:'defineProjection',value:{contract:'extract.read.v1',name,field}
}));
export {seed as bootstrap};
