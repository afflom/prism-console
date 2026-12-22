export const bootstrap='bc2f28619e68a5ad4014500b51c0b098eb3b3840be5b21f79d46b37992c9ca61';
const edit=(name,source,columns)=>({op:'defineProjection',value:{contract:'factor.record.v1',name,source,columns}});
export const edits=[
 edit('DraftArguments','compiler.privateRequest',['arguments']),
 edit('BuildLineage','compiler.reviewSubject',['sourceBlake3','kernelSha256','version'])
];
export const reviewedChild='cb531db5912bf0681b1a5a3ff6e8b9624a7fcb7bea35b710c478baca4f428075';
export const reviewedSource='blake3:993ec6d43be60741543722bfc4d6190c667afda486b0fd40273b7b2a6b3401fe';
