// Each approved input has its own reports. Never fall back on a misspelled name.
const images={
  'unsigned':['migration-unsigned-b65ab7b1','b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909','27d92e8bd10b2b442a1b453cf4f24a1623950395cca15f9e8f3a8d4415822fea'],
  'combined-handoff':['migration-combined-1497af91','1497af91cb96844fcb7557fe88d8a802af7667542dfcd2318e843d71c1b9728b','79ff343c435c0eb808762cf69f186b368d204f0d27c8ae28d8d27d48fbf950c9'],
  'studio-handoff':['migration-studio-6e22e126','6e22e12603411e93ac0a787d2b4b6f42de2c00018cd8a7a0917226c1f634f962','5c7c79c3e976633b69d9a67ad16eabee8a201a0f84810399e982900e183eb97c'],
  'handoff-files-child':['migration-browser','197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd','8a59e62d1c26c5497ea76c3ee1e758aec8ced2611430d2eda3f8008cdc077c07'],
  'runtime-integration':['migration-integrated-5d284546','5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b','f19a4099baa309681b846533b354648c92e8ea1f8c1a6bd8d25d16d9051cb8bd'],
  'runtime-expanded':['migration-expanded-89efdfd3','89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236','a8ef799556780ee1afa8a71527c26029c16e73d7310c9ed98752afef510140cf']
};
const name=process.env.PRISM_REVIEW_IMAGE??'handoff-files-child';
if(!Object.hasOwn(images,name))throw new Error('Unknown PRISM_REVIEW_IMAGE');
const [directory,digest,source]=images[name];
export const integrated=name!=='handoff-files-child';
export const summaryName={
 'handoff-files-child':'journeys',
 'runtime-integration':'integrated',
 'combined-handoff':'combined'
}[name];
export const input='build/'+name+'.json';
export const output='build/'+directory;
export const reviewedChild=digest;
export const reviewedSource='blake3:'+source;
