import {readFileSync,writeFileSync} from 'node:fs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
const read=name=>readFileSync('build/'+name+'-seed.json');
const receipt=verifyFormDistribution(read('testnet-instances'),read('factor'),[],
 {bundle:'4e93f4f2f0d35745a1cade399c547d325bb9d88b3e811ae6b40a40a35db04e67',kernel:'18dc2a599a5f3d26fa129b0d547b602e071a4a8c0c63eebc209c0d5e5f5cc41b'},read('page-authoring'));
writeFileSync('build/testnet-instances-assembly.json',JSON.stringify(receipt,null,2)+'\n');
if(process.argv.includes('--drafts')){
 const draft=verifyFormDistribution(read('testnet-drafts'),read('factor'),[],
   {bundle:'cf5c10a164ef77cf1c113eec384c5c73b06ccf191b3244c51fdf9240ed8e24f7',kernel:'d9a255f36568c099a3b39d824d21ab7e20efa6f43dff66451ae1453481360b4c'},read('testnet-instances'));
 writeFileSync('build/testnet-drafts-assembly.json',JSON.stringify(draft,null,2)+'\n');
}
