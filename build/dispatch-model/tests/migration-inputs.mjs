// Reviewed contributor distribution. Changing the candidate requires review.
if(process.env.PRISM_REVIEW_IMAGE!==undefined&&process.env.PRISM_REVIEW_IMAGE!=='runtime-integration')
  throw new Error('Unknown PRISM_REVIEW_IMAGE. Unset it for the contributor build.');
export const integrated=process.env.PRISM_REVIEW_IMAGE==='runtime-integration';
export const input=integrated?'build/runtime-integration.json':'build/handoff-files-child.json';
export const output=integrated?'build/migration-integrated-5d284546':'build/migration-browser';
export const reviewedChild=integrated?'5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b':'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd';
export const reviewedSource=integrated?'blake3:f19a4099baa309681b846533b354648c92e8ea1f8c1a6bd8d25d16d9051cb8bd':'blake3:8a59e62d1c26c5497ea76c3ee1e758aec8ced2611430d2eda3f8008cdc077c07';
