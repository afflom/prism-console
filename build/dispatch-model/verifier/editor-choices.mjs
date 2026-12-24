// The editor's forms, the order of compile feedback, which edits touch the same
// thing and what a signature is checked against, once they are in the source
// model. See docs/evidence/editor-choices.md.
import {pageHelpers} from './signing-flows.mjs';
export const editorChoicesImage='d803af5e11804726393ef1463409ee4a9adaf2016b87b354182b79014f9a5b7b';
export const rules='9ed6d4fdb24eac3a89451b2b94e00d8ee265870c014bca4cc27d22ae3fbbbe5d',compiled='bf4d77aead948eef3e21e226ce980ce485c29668edf17216ac303c75b0395f77';
export const signing={rules:'9602e438a90800eee333b79d4a8f0597640abffc75843eb036c86a66fa0750ed',compiled:'9b32109d526ff9f8b0fad08e05cfd4c06d12d5831f9fb6b91bc20a8e463cebe7'};
// Functions that are gone. Their decisions are flows and rules now.
export const removed=['changeKey','selectService','selectRecord','selectInterface','selectInputs','selectContract','selectModel'];
// Functions that were written anew. They keep no earlier review, but the
// unchanged callbacks inside them do.
export const rewritten=['compileLiveBundlesInPrism','deskValue','deskAct'];
export const choicePageHelpers=pageHelpers.filter(([name])=>name!=='changeKey');
// Exact bodies of the callbacks in the editor's group. They stay counted until
// someone other than the author reviews them.
export const editorHelpers=[
 ['rebuildWorkspace','3bf0683b608755c2bd8eb1602a8f74ea0bd6b90b212d94710f77461d5ffa7054'],
 ['compileLiveBundlesInPrism','69f0b85f2339aa3b0f49768aaf6222058fcc38316aaf9522ba97bb5d372123c9'],
 ['showWorkspaceGraph','4c1eee2e92d7d4a4c7f1cf45842df5c5ea612849dd2de9ac41088f7b9b83e8a8'],
 ['(anonymous)','419124c5dba38488fffa90d10a6183ceafe8efb7dca091b710949aa0cb862719'],
 ['(anonymous)','91212c88e3a3b788223c25bd58309fc124303bd3f8c975938a604159595bc41e'],
 ['(anonymous)','98cb5b78a7f4513890fd319a4855c68f10764444c07dc7e32ac86dbfec6c6e12'],
 ['(anonymous)','5a700dd5d2c3a9fbdadf1ee38e155b73aa01c5f1502ff90879cc6693a68f5d8b'],
 ['(anonymous)','9f7ed73828e42c67b6969f7e6c38961a0f87c54ae86f2886f5374498c2e45c37'],
 ['executeMachine','4bfae3ef0c37a69a9d680ea5b19d33a190fdc82cdd0a751974a938633fa7f761'],
 ['(anonymous)','cb837a9544e6c3c9d28de831e716be2e9151e504ff3ba8b3379c55f74cc8d654'],
 ['(anonymous)','861603f19049246928419844c28cd9f757b4755f35ddd5fb01d48712345fc558'],
 ['v','2637181f501a45e973b59dc8e2856cede93898f51b96c8a3d14939a99f60e009'],
 ['get','4424d3dc2059cacfdeb58106d092c56b4210433cf667ad2b7ab60c0098dbca81'],
 ['(anonymous)','ec3e1425d0d8d3d49c92ba60e44b0407b0a317534a915bf3991ff26ca2d049d1'],
 ['(anonymous)','64d15fbee3a212ca30cfbbffccb61d4cac9b638c5c47abf0b2ceb48459cf3b48'],
 ['drawMachine','2d5450df298873f31d357d89a71c801afdd9b7cb1ea55cd881ef27078cf99396'],
 ['(anonymous)','97f903ed5ce663d7b15de543e44160ae66c85fb01fc9f08d5c7b5fc689a87cb0'],
 ['machineField','9fb9a7e748b8f55cfdbc83c64ad91f96e34c47a06346fde79958bad8b0b0a8b4'],
 ['checkTransitions','eeae3c8ac6177bcca1023ab8589805e29ecd282a589aa77893036a73cc41dd68'],
 ['(anonymous)','11c01c5739c23b627908ac5e5ad922e342bfa332ff48ac29a44bccc4a077f964'],
 ['deskStep','365e1bfaaac0ee21d14b1a4e9fefb017775372e38102f669f3bf755fbd2191d8'],
 ['deskText','14b8fda5a8fb7b17f27b16db59bfb8438a07badd58a80709de553ccd18e60a58'],
 ['deskLabel','4a6771c85c147ad14123712bd3992c5a8cf8a59bbb0a544766b0fca8e2e0fdcf'],
 ['deskShow','a37abdef04befa6afd7925d5b5b3326be81af64c5cf61e15f78289a3dc2ac0b1'],
 ['deskReport','e4a5318480a55f74353a738e6cb4dc5ded80ceaf2e69624e2f199416651ec31f'],
 ['(anonymous)','d517733605ae38fac325a106087b3531f1bfd8dee19dce67f6c5796ed8f89952'],
 ['deskWays','971e01e4cb1064f19bb51ee0601a8220de2fc35edef4dc13ff446924a2c2edc4'],
 ['(anonymous)','145930eef26e6c0f350220ce86a60e405862ae08de386aead04f40ee1d7e2c9e'],
 ['deskLayout','1dccde05f4c6a97b98876277f7be8d8c904998831d38d14b4270cbdeed683799'],
 ['deskRefusal','a75f4a890ecb320e6c41ac522b7738de7b4fc2a4f7b5d4bffd1e325d781896f8'],
 ['nextLabel','1684d4de76a2c00c3e851ac3fef4599eefaac424b810e1677e14c974fa4cc203'],
 ['targetName','87ab46f7b630b13654e9cfd208159ac7c5d3e8bd215df2969a480db8a85fd269'],
 ['serviceField','f58baef04b112ee6fdddfd8cbca27cdea75de47f823d0b989adafe8add8114f4'],
 ['selectedFields','8b9720d8d297da6d4721d3a0af86df556e7769362bd2fe1a84a13de6881c6319'],
 ['(anonymous)','8abc3dc452077331a87f22e36266074558669487de166815377b5c5c66b26249'],
 ['showContract','f591d71ca6fa3e7897282b8a891740ce7568ccbca5dbad1415b13c3be9a42593'],
 ['(anonymous)','21c9e2453ce6fd8b3a12dce0e83352b04b25b3c511dba366a87aed57dd001520'],
 ['listFields','cc75aba58dd8b223f9ac9ff7cd8162e47d99fe12e9ebcecd1c41f45146206f29'],
 ['(anonymous)','0ccbb4ce839930a8966dbdee19fcdaf4916d3be6c13bd624751ff3964a96af6a'],
 ['workspaceRequest','08b4d6d14a2a071467f291ddca0055f4b00755aee639a172f9c9b1c0f26518fd'],
 ['draftRequest','cd8e4efc5dddcd80d8e30ec060dd88f65978e2fa3ebfd3be0fb1dddda12f3f91'],
 ['restoreMenus','263acf8086b08c3b37a58ffebf7f6589ae6898e06512cdc4fad5ea713a72e50a'],
 ['h','25b70ea23a4667afd32581a77288b1c746537228938880e6a5fa08e6e5bd7bdd'],
 ['n','ecbeff8bb57681d9b9bcb3baff9541698b0417019a67c623f76cc9cadb833d87'],
 ['(anonymous)','ae9cb44eceece32f908e17e277bb685945a7701a71c3f1e03b706ac9c29dba2d'],
 ['(anonymous)','08a27789b97457d64bc03d4575bfeadd21eb688b3e1e0e061ded021fa7f852aa'],
 ['(anonymous)','f5b16b3a28ce83b41b5a448fb80af69dac1d392b5678074b044c2c1dc528db79'],
 ['editWorkspace','67ee81875157d306936fd12dc65988adc8c095fef12269b137977cbaddb33bf2'],
 ['deskRun','7fca2e17610966beb55507ef4cb0784c8417bcbe4e5afa30715ae3fe755dc96b'],
 ['(anonymous)','8568aa833a927dc36af31b31ced83a7126cba5d5fd9ddfc384a0436ec0a733aa'],
 ['(anonymous)','842b81fac1dde10e1d57d23c077dfb91952eb69c1116b6f298436bf409d0b5e6'],
 ['deskPut','7b6481df7aeec6040cbabd713d34ca18ccf3e6c90f6535513a61c602c6772f59'],
 ['deskValue','346af5136769ad1767b1be1dad2682047a48a053bd26a93d3e44a11c21798106'],
 ['(anonymous)','aab713e35800f802602f235965a102d90f9660075784309582231bfc40aa04c4'],
 ['(anonymous)','143072e146d11a0b084ae1479fe493fc097ce031a204a689476eda598af02377'],
 ['(anonymous)','c6332707a065b05197d7656f72ed2b157a120b4295fc33e94fd93bfc60ddf299'],
 ['(anonymous)','a629cd2e40d1d36025a499edb9a6a79fea9c2961254176bd49e767ce7db75c2c'],
 ['(anonymous)','c6332707a065b05197d7656f72ed2b157a120b4295fc33e94fd93bfc60ddf299'],
 ['(anonymous)','5aead4b3d84d9684b5f361717046ceab2e0cb62857dc31cb9c894592737868c9'],
 ['(anonymous)','cc21dc4126ce2e755112af30748db92517854d5ab9b265f48c34be19868d60aa'],
 ['(anonymous)','851758e5202a95f81b2059c750f17010e09304e5c19aacdcf91a3030de962b94'],
 ['(anonymous)','40b890927323c1c7c8afb34f8afeae00788b2485bbbf6c7b08b6ec28d01423bb'],
 ['(anonymous)','3833a82a8b7e9493371113da45e13d8dbdf354dc535d479d85fa7c5a8bc78236'],
 ['n','4d409c4801e9a708dfe171dcb952691e43c9cfd282a1445ad533c479c5fcb9d7'],
 ['log','31c461f2a7c550dad2263e4f7bfd7669431fbf1a3c9ec3ec59569b1053b61cd5'],
 ['version','ac95cd78a7f9c63ff60b6ea4a0984c82e0a231a5c9f4b448fb169722cbd709d0'],
 ['(anonymous)','efb9de879ba78e858778729c9a856776b30f366e87222e0a58a5c01dafb501ec'],
 ['(anonymous)','14e0a15db9e2d264420856a8e51be6a43977492eb16c4512a35bd21fd19db0e7'],
 ['(anonymous)','0c09d4cd376a4ee4eb7d8d03070a6d3e960d2d0518aebc1912ed0981ba81eb58'],
 ['(anonymous)','59f3e1f0c8436a0ac47052caa47651822122dc65e81c53d28cccd99bf81b7b44'],
 ['(anonymous)','83811cde1046f172f8a607f890f692656ed5195dfa2f1f725dab004e18b43a4e'],
 ['(anonymous)','8c3a794d1d61fe7769b990ae67f1dd8b8d6f377414add5bcb6b450ff08e4e620'],
 ['(anonymous)','4e53f3124dd83008411988e834add51f909dc3bc30bd0bf8007b8a7908eaefe2'],
 ['(anonymous)','372b00124076484cc4859d73356af06b84bca4b0e86c83240963485d0c940bcb'],
 ['(anonymous)','a84e5d6cb08cb97471c775a029ac66a086dbd187259ade7df93e701efb8dc8b5'],
 ['deskAct','c44c222b3ea60c21a4c2768b82ff01d51f390685a21d21283817f37e08245d34'],
 ['(anonymous)','e5ffa127e9c95c25e87877c2c8589c1fa8f19cf99c704f0af3690a7edd81029b'],
 ['(anonymous)','bd6f45f4dd9751717319c67a60d04b0224a2e22eb86fdd54d9888cd628a80157'],
 ['(anonymous)','81e6cb3a060109e6f56b4520b8d6e2a622a299622c0d0f0b8fc3c50d4096861a'],
 ['(anonymous)','3060cfd95a467aac688cdfdaf16f1c843143bca67205951f049c7d7a24994b67'],
 ['(anonymous)','bc099a920f9c02eebf91048821c5bc869c14eae27e2a66590dbb988157b7c569'],
 ['(anonymous)','56f6ff115a0d193dff888a9bd43d852c5b48f27b3aeadfc08806f18c81ddab40'],
 ['(anonymous)','586096d6118dbcc980fce2445867026a68ac34f7230d9840cc4882712a58fcea'],
 ['sendHandoff','37f2ce2eb80abffa5f7af9172497795d5b22881744a303f6f6f68fe369bba5cc']
];
// Only the exact wrappers, nested predicates and authorization continuations.
export const choiceSites=[
 ['rebuildWorkspace','compileLiveBundlesInPrism','69f0b85f2339aa3b0f49768aaf6222058fcc38316aaf9522ba97bb5d372123c9','generic-interpreter',['compileLiveBundlesInPrism']],
 ['rebuildWorkspace','deskValue','346af5136769ad1767b1be1dad2682047a48a053bd26a93d3e44a11c21798106','generic-interpreter',['deskValue']],
 ['rebuildWorkspace','(anonymous)','372b00124076484cc4859d73356af06b84bca4b0e86c83240963485d0c940bcb','generic-interpreter',['deskValue']],
 ['rebuildWorkspace','(anonymous)','a84e5d6cb08cb97471c775a029ac66a086dbd187259ade7df93e701efb8dc8b5','generic-interpreter',['deskValue']],
 ['rebuildWorkspace','deskAct','c44c222b3ea60c21a4c2768b82ff01d51f390685a21d21283817f37e08245d34','generic-interpreter',['deskAct']],
 ['rebuildWorkspace','(anonymous)','bc099a920f9c02eebf91048821c5bc869c14eae27e2a66590dbb988157b7c569','generic-interpreter',['deskAct']],
 ['rebuildWorkspace','(anonymous)','56f6ff115a0d193dff888a9bd43d852c5b48f27b3aeadfc08806f18c81ddab40','generic-interpreter',['deskAct']],
];
export const proposalEditorImage='307a71f295261fa8313e343c18b73d9b1b27f254f4d1155d6f7e27ebc728be73';
