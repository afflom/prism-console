// Local cold build only. This is not a reviewed workspace revision.
const image=process.env.PRISM_MEASURE_IMAGE??'measurement-combined';
if(!['measurement-combined','owner-fixed'].includes(image))throw Error('Unknown measurement image');
export const ownerFixed=image==='owner-fixed';
export const reviewedChild=ownerFixed?'1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef':'b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547';
export const reviewedSource=ownerFixed?'blake3:783e55b4107bdfc03734a30e3a8d74c63e5277c0220e50493b7eee5cd32fa356':'blake3:8c5d928af6cb99403af652363fb49ce670300e7ac614b0ececefe1d45881f902';
