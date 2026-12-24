// Local measurements only. A row binds both the exact bundle and its source.
// The two historical size-only runs predate signed refusal replays.
const images=new Map([
 ['consent-successor',['2c01749b5000e5d21494ef4cb479b810e802d10246f8386663a3d7c9ffafcd0c','blake3:63db3ebecb517adb4e2e9e04a338f6b16151ff3ccc7ac19b9b8259e7a27cc083']],
 ['peer-successor',['ee481a58e072ccccbd32a97353abec9b388495f23e89793392750e97932ad789','blake3:e8aaadda5719af7555aa3f3e6c86a0eb3bcbd91c8756cf5b0572e689b369b291']],
 ['consent-inventory',['505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e','blake3:b60a7e38c24bc3ca8cc4620e2b1b3cd8d06cd4f786e275605d1c84ef1de06e70']],
 ['peer-inventory',['ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9','blake3:c3cf428a0f772ae438437fe9ee8656d5a76b80be4e861b227e0e61b785bc448d']],
 ['inventory-browser',['f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90','blake3:8a2e8896931d1314f2b2587b09c9aa8d2a043b824a861a1ecb29dbd1a39144c9']],
 ['compact-successor',['b49e4ad42f19bc89592e61a5713138e23364fb35c174c02be70caad28fa61a03','blake3:3e51266fdfe3626d03ac1632acafb6c3bea53081dc374b0d5e8d06a066ea2d23']],
 ['bound-successor',['8664246ea7d4819ac6131a976b0310ba4f9a92b5924f8d0abd35636e119aec8a','blake3:3835d913dbabdd7d4e40eaf5ac1350177eb645b7f73487a63ae10e6407870c65']],
 ['bound-browser',['07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416','blake3:d06d9274674788c95d1bedff73f5e7828fa4ca30cb21a0edcfccda53a6072fea']],
 ['parent-successor',['e74acbe89dddfbf19cce04747372356ac274e6a746294095d601d2a261107895','blake3:06d3a9c02951f85efc57abb5c4d0ac77621a116e82c8ceb6a8ffaacf9daedb6a']],
 ['signal-successor',['80a3fba7351298a8776130345d8ae9c9a9fa6cd0dc178cf41dc8bca1517d3c5f','blake3:01ed8ecc26589f3e92b77213d90d130c9489667fefaeb853512c24f2ef3bb7fb']],
 ['common-signal',['ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501','blake3:681b1fba94096854e0d4493c5c1a63883310fd1c4335b016dac21033557f9f28']],
 ['replay-successor',['f43589e531150b41273e8dda4e2fee7413e94595dab800cee11f10ee134023bd','blake3:3cb279c06ca5a839891cf97588dd4106b64caac0f1709d2ea7da47cbc747b039']],
 ['common-replay',['d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01','blake3:5c480c23ba8d1de071154785d1f24c2b6cc1737f4406bd84a50c89c325e591c6']],
 ['common-host',['f8d4d399fcce4eac50bd287684a39cf401312b4326b91472d85e2d0cc7ad97f6','blake3:f10c5d57d9ac371fa2926ebdd3160b9a4331c8434a90bb1eb5716c3c5b8b2cb2']],
 ['declared-successor',['98ab664e70cdbe2644fef25b11aa4253685149b1711d2c3987eb11434a84c7e1','blake3:39ec959ef3791503ef8caa2656912509f9b2633db8a1091db8379ac91331ff67']],
 ['declared-runtime',['b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909','blake3:27d92e8bd10b2b442a1b453cf4f24a1623950395cca15f9e8f3a8d4415822fea']],
 ['enrollment',['3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1','blake3:c09fa3d5d208a49b8c82c96028b3497a8e8782dd4cdabb4783188bb30263bdc9']],
 ['shared-enrollment',['5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2','blake3:6aedd081c22a2ffca223088d50a92ed654b1d3899c68f40682dbd80d92e736ae']],
 ['reader-reset',['ae4a084b4742f75bac480a939b57bee43378178a3391f521d3f2d2d9ccb5c241','blake3:fc0809434853aad7abcce995a6e49d615e0eaa69c45947a7f03b7c9142b8a2f3']],
 ['combined-browser',['72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800','blake3:d31ba016cdc520c149ed25829a87fbd8b35888d97d2f92f7f141df889aa447f1']],
 ['guarded-capacity',['9bea12a5b8d2fcd1dc9ff1d1d696eda5f2dc425c866ac54a3ec387f45910db75','blake3:169d070478e559c06094dfbcaa93e00f036aecda86cedf812c3e67d1c7ec68ad']],
 ['shared-browser',['51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb','blake3:a28582180fcc4475c38f8ca162ac6213901029a0afd73314927627194f3b9054']],
 ['ordered-readback',['c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67','blake3:fa695cecf31ea23e41473b3ff569d3d7e26d846161d674d0f24727ca24296b9b']],
 ['owner-fixed',['1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef','blake3:783e55b4107bdfc03734a30e3a8d74c63e5277c0220e50493b7eee5cd32fa356']],
 ['routed-headers',['6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9','blake3:bbb2cd1e4a8f093a9c94a8a538bfdc792f7284cd1da53aaa7511db8d81c94a64']],
 ['successor-policy',['9571739dda285a1985c42c70832f384add5c6ebef1f6a55ced67189d5953345a','blake3:85b50e00974ac0e559b982f08b15b3dee07d0bf83217bd2ebd53672465ed285b']],
 ['authority-parts',['91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2','blake3:e200d48d92bb1203964cef2ba3dac3220b4bfc33fd5c695fc6ca5c5c535f7a41']],
 ['identity-observations',['99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354','blake3:1e08da550ef44d018fc3f584cc195473fc7cc38e6fed136b5b4c9422d26b827c']],
 ['directory-transaction',['36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de','blake3:c1f4b3494394d05c0eaea6c208cf286d10357d82a052a67aa0f69f77382dd0be']],
 ['transaction-editor',['263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e','blake3:c2bc6f864e90ac7b20b7536aca48146076c94b9ed1de5c4894a511b012f528a3']],
 ['issuer-requests',['493f4ccdb15df8adb865e6ff8ceef0baf6f517ef04a2ab473e2efef14062453e','blake3:92b645e195faedb01c89b42ebfd3af2061fec9f063d394b77b6518f5b510eafd']],
 ['issuer-registration',['d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56','blake3:4423a463de544387847ca3875d68131e28534522f4a5dc3dfdf2664e7cfaf6ba']],
 ['issuer-browser-checks',['5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757','blake3:c89d673a2a8b30748e10af81cc805a0770119bf18a4deae554b8d73035b8c635']],
 ['live-version',['4381b08108de40760763a26e5b04432b5764419dddb11b37ee9278ce1cee71ba','blake3:e89d87b6026977475e2e524c73d791b82bdf0462cb18472ed14c242be5a5a33d']],
 ['live-continuity',['f56572cc5832b59025a2b8aa775ba4114bddc4f30558223336acc49a60ae38a6','blake3:c97c51f576a9408b967a0ccce7586180800a2426f841e281f663f8b362ded374']],
 ['edge-response',['51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e','blake3:2de477da633ec58043d2309cc96dd79813f4064292a14722892aef35915cae85']],
 ['catalog-locals',['6f2683025ca6b823d6dea19ac5f009157bef5bf7d99f5da6b8961e2023389eb4','blake3:1440bc88a32fcafab1b2e780bdb2380df6bb29a87d616465605f6eda19e612cc']],
 ['combined-live',['6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be','blake3:6a809dd8e8845f09608c473849ecfe89a73fbc6ed2ac6ae35444934bf0525b5e']],
 ['combined-account-views',['5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8','blake3:5a6be12088fb22d5ee2bafaad801d38dbb2dd1b4802e79e00228570023139c3d']],
 ['issuer-transport',['e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','blake3:ae80d044de283dc6cd1b3f874000b99f2cc1ea771be715eb4a6c2be96fd7fe37']],
 ['json-headers',['d0642aacef920c2a114235d15f6934acc8d3c6435942f8497bdeef6456c3d93a','blake3:37913384e1872db856232c5c0a1810198bc678ce277e39ee2da2545a976d5f69']],
 ['peer-address',['760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65','blake3:58e19e5c3629ffcd8d0fd69731598ec9454db03c1c3802127a303484c4dd7be2']],
 ['measurement-combined',['b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547','blake3:8c5d928af6cb99403af652363fb49ce670300e7ac614b0ececefe1d45881f902']],
]);
export function measurementInput(name){
 if(!images.has(name))throw Error('Unknown measurement image');
 const [reviewedChild,reviewedSource]=images.get(name);
 return {reviewedChild,reviewedSource};
}

// Older transcript and admission comparisons without standards measurements.
export const reviewPins=Object.freeze({
 'authority-trust':'a73709835045b131faa1153fe7d20b42389c3fd53f17d9ad537c9ebb9599dbf1',
 'authority-trust-edited':'42b75873b792c08750132b6bf424d5aa6d3808e81e62055de86d236d61a5ed41',
 'publisher-studio-ownership':'0305ecf7e058ede36374239da387b76aaec7fafdb14e84d2d23d4a40509f1d7d',
 'compact-browser':'5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d',
 'short-scopes':'317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584',
 'lexical':'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc',
 'selection-measurement-combined-short':'fe8d04ec7eafbc39189e390a46f4011831a6631c3149b2797d229544a2a55600',
 'edge-calls':'378ec355e89e3c733bc616e11cfff44bc0ecbb9e707fb81eee28e28298673408',
 'combined-handoff':'1497af91cb96844fcb7557fe88d8a802af7667542dfcd2318e843d71c1b9728b',
 'publisher-combined-view':'dc37ea013f4ced337c78c79717ce95154e64f56db7994d28936bce71bb581703',
 ...Object.fromEntries(Array.from(images,([name,[digest]])=>[name,digest]))
});

// Expect all capabilities to pass only for these exact reviewed inputs.
const declared=['declared-runtime','declared-successor','common-host','common-replay','replay-successor','common-signal','signal-successor','parent-successor','bound-browser','bound-successor','compact-successor','consent-successor','peer-successor','inventory-browser','peer-inventory','consent-inventory'];
export const declaredImage=name=>declared.includes(name);
export const declaredDigest=digest=>declared.some(name=>reviewPins[name]===digest);
