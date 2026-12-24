// Exact policy and browser consumer for the modeled graph version step.
export const graphVersionImage='a22463b2f9adeeeadb87bcf6c51e3ecf376161f0483815ae0b265e9d3416c190';
export const graphPolicy='c800d22c9b89e010e88a442b54d0be6cf6d5962ea48de0968a83ef3a4b0db2e2';
export const graphConsumer='874528375aa67761ab4854267c78c06aec77508b639f7e919bec34ffe5835dfe';
export const graphGuard={$equal:[{$blake3:{$canonical:{$get:[{$input:'ui'},'statementChecks','policy']}}},graphPolicy]};
export const grantVersionImage='7514e4cb0fbcd4ab3abc55641dd8d5fa66d76f23d242d5427fe633be4cdfe8ff';
// Independent review 8012385463 covers only these nested helpers.
export const versionSites=[
 ['recordAccountAction','checkVersion','6a6a89d567e304c7e9bd14a6afa0c5cc829ffd770f3bed8d8dc98da1592f1dd6','generic-host',['releaseReview']],
 ['recordAccountAction','parse','e9d26e6bb307e5178f9bba6d65edba9aff85caade90fa73712dbe04921f3c634','generic-host',['releaseReview']],
 ['recordAccountAction','graphTarget','18ab48635e63ed025197657da88557077900a77f709292ecb65da71d142347ca','generic-host',['releaseReview']]
];
