// Local cold build only. This is not a reviewed workspace revision.
const images=new Map([
 ['owner-fixed',['1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef','blake3:783e55b4107bdfc03734a30e3a8d74c63e5277c0220e50493b7eee5cd32fa356']],
 ['peer-address',['760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65','blake3:58e19e5c3629ffcd8d0fd69731598ec9454db03c1c3802127a303484c4dd7be2']],
 ['measurement-combined',['b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547','blake3:8c5d928af6cb99403af652363fb49ce670300e7ac614b0ececefe1d45881f902']]
]);
export const image=process.env.PRISM_MEASURE_IMAGE??'measurement-combined';
if(!images.has(image))throw Error('Unknown measurement image');
export const [reviewedChild,reviewedSource]=images.get(image);
export const scoped=image!=='measurement-combined';
export const ownerFixed=image==='owner-fixed';
