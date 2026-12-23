// Exact policy and browser consumer for the modeled graph version step.
export const graphVersionImage='a22463b2f9adeeeadb87bcf6c51e3ecf376161f0483815ae0b265e9d3416c190';
export const graphPolicy='c800d22c9b89e010e88a442b54d0be6cf6d5962ea48de0968a83ef3a4b0db2e2';
export const graphConsumer='874528375aa67761ab4854267c78c06aec77508b639f7e919bec34ffe5835dfe';
export const graphGuard={$equal:[{$blake3:{$canonical:{$get:[{$input:'ui'},'statementChecks','policy']}}},graphPolicy]};
