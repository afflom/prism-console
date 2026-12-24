// Each approved input has its own reports. Never fall back on a misspelled name.
const images={
  'consent-inventory':['migration-consent-505676f6','505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e','b60a7e38c24bc3ca8cc4620e2b1b3cd8d06cd4f786e275605d1c84ef1de06e70'],
  'peer-inventory':['migration-peer-ffe562d1','ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9','c3cf428a0f772ae438437fe9ee8656d5a76b80be4e861b227e0e61b785bc448d'],
  'inventory-browser':['migration-inventory-f2d080a8','f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90','8a2e8896931d1314f2b2587b09c9aa8d2a043b824a861a1ecb29dbd1a39144c9'],
  'bound-browser':['migration-bound-07fe94c2','07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416','d06d9274674788c95d1bedff73f5e7828fa4ca30cb21a0edcfccda53a6072fea'],
  'common-signal':['migration-signal-ed65d835','ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501','681b1fba94096854e0d4493c5c1a63883310fd1c4335b016dac21033557f9f28'],
  'common-replay':['migration-replay-d5bd7593','d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01','5c480c23ba8d1de071154785d1f24c2b6cc1737f4406bd84a50c89c325e591c6'],
  'common-host':['migration-common-f8d4d399','f8d4d399fcce4eac50bd287684a39cf401312b4326b91472d85e2d0cc7ad97f6','f10c5d57d9ac371fa2926ebdd3160b9a4331c8434a90bb1eb5716c3c5b8b2cb2'],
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
 'consent-inventory':'consent-inventory',
 'peer-inventory':'peer-inventory',
 'inventory-browser':'inventory-browser',
 'common-signal':'common-signal',
 'bound-browser':'bound-browser',
 'common-replay':'common-replay',
 'common-host':'common-host',
 'handoff-files-child':'journeys',
 'runtime-integration':'integrated',
 'combined-handoff':'combined'
}[name];
export const input='build/'+name+'.json';
export const output='build/'+directory;
export const reviewedChild=digest;
export const reviewedSource='blake3:'+source;
