export const bootstrap='f98fecc7e369f78de82d56277a9b182efcb02702a403fa1fb20622e00c756d6b';
export const edits=[{op:'defineProjection',value:'prism-testnet',control:'drawer.core'}];
export const operations=[{op:'upsert_concern',prism:'otel',payload:{id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'}}];
export function parameters(r){
 return {operations,revision:{sourceBlake3:r.sourceBlake3,expectedSource:r.baseSource,checkpoint:r.checkpoint,checkpointBlake3:r.checkpointBlake3,
   kernelSha256:r.kernel.sha256,bundleBlake3:r.bundleBlake3,reviewSubjectBlake3:r.reviewSubjectBlake3}};
}
export const reviewedChild='64b4edc2fdaf0de6c3d5261e4633fe44454d7a765a1131141ae33042db0606f1';
export const reviewedSource='blake3:18ad05efcac5ce453c14b867425c9b45cbb8d95f83f77e4f2575c6e11d6f2fcf';
export const reviewedSubject='blake3:4430b4d3d6dbe3cb9d730d1648b8bc477ab40b2a535e59cdc6fced1049f08886';
