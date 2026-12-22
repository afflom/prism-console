// Installation bridge for the existing graphical workspace. The ledger remains
// authoritative for every state transition and supplies the per-name heads.
import {installation} from './release-install.mjs';
import {caseInstallation} from '../verifier/editor-cases.mjs';
import {recordingPath} from '../verifier/recording-input.mjs';
const {change,finish}=await installation('editor-cases','testnet-cursors',caseInstallation,[]);
change("const identity=await refresh();","let identity=await refresh();");
change("const receiptKey='prism.testnet.receipt.'+identity.owner;\n const cursor=sessionStorage.getItem(receiptKey)??(snapshot?.owner===identity.owner?find(snapshot)?.head:undefined);",
`const legacyKey='prism.testnet.receipt.'+identity.owner;
 const nameKey=value=>'prism.testnet.cursor.'+JSON.stringify([identity.owner,value]);
 const receiptKey=nameKey(name),legacy=sessionStorage.getItem(legacyKey);
 if(legacy){
   const confirmed=await refresh(legacy);
   if(confirmed.owner!==identity.owner)throw Error('Refresh after switching accounts.');
   for(const row of confirmed.instances){
     const key=nameKey(row.name);
     if(row.head!=='new'&&!sessionStorage.getItem(key))sessionStorage.setItem(key,row.head);
   }
   identity=confirmed;
   sessionStorage.removeItem(legacyKey);
 }
 const reviewedHead=snapshot?.owner===identity.owner?find(snapshot)?.head:undefined;
 const cursor=sessionStorage.getItem(receiptKey)??(reviewedHead==='new'?undefined:reviewedHead);`);
await finish("const nameKey=value=>'prism.testnet.cursor.'",undefined,[recordingPath]);
