// Keep the observations of each bootstrap generation separate.
import assert from 'node:assert/strict';
export const images={
 'studio-ownership':['studio-ownership','0305ecf7e058ede36374239da387b76aaec7fafdb14e84d2d23d4a40509f1d7d'],
 'parent-evidence':['in-memory','038907048b0bc411482b0817c8ba749a97792b4ce9910f1f27b98c7a8b54a3a6'],
 testnet:['testnet','f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e'],
 integrated:['bridge-image','5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b'],
 expanded:['bridge-expanded','89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236'],
 combined:['combined-handoff','1497af91cb96844fcb7557fe88d8a802af7667542dfcd2318e843d71c1b9728b'],
 view:['combined-view','dc37ea013f4ced337c78c79717ce95154e64f56db7994d28936bce71bb581703'],
 scm:['expanded-scm','9eef5ae1c8b410e52f6f29e15026f87b4aafb45d1c6a18dc3a486d45398bcad3']
};
const options=Object.keys(images).filter(k=>process.argv.includes('--'+k));
assert.ok(options.length<=1);
const name=options[0]??'integrated';
const [file,pin]=images[name];
export const imageFile=(name==='combined'?'build/':'build/publisher-')+file+'.json';
export const pinnedImage=pin;
export const reportPrefix='build/publisher-'+(name==='integrated'?'':name+'-');
