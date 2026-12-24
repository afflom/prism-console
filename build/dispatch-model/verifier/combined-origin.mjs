// Pins for reviewed origin projections. Neither digest is a release verdict.
export const candidate='6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be';
export const projected='ed96eadf29fda6776b4f3e8120fc7b262c7b009cfc6a0bafc7c37d240b9a34f3';
export const originOnly='33a3b0cb2dd06de5bbd065b3ab9537677de5bf30cf04a8321d1f36679b92baea';
export const projectionPath='build/publisher-combined-bound.json';

export const issuerTransport={
 candidate:'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536',
 originOnly:'c6a19fc96ca360e2a5276d0a53de9aef9d479cd5e11dca6ddbfcecd1fa734485',
 projected:'d5e40d055a6745ce37864b92fa5153b54459ef51deb4f9492848ce4cac774fde',
 requestSha256:'98d526a5452c080484510db092bec5e80997902af2fc2edb86edc41e69fac9c6',
 seedPath:'build/issuer-transport.json',
 boundPath:'build/issuer-transport-bound.json',
 projectionPath:'build/publisher-issuer-transport-bound.json'
};
export const sharedBrowser={
 candidate:'51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb',
 originOnly:'54f8874a15f21cccdc577811a4ed6652f7938b863472f9e38972ce47e17b1841',
 projected:'b2414887ea4a2577dd863eb065844b8b6afe5712bb3cfa847da7731fc9a0ebc6',
 requestSha256:'19fd42d725333fecf058e649c838745f787356f84103997be7c1b122ce2195be',
 seedPath:'build/shared-browser.json',
 boundPath:'build/shared-browser-bound.json',
 projectionPath:'build/publisher-shared-browser-bound.json'
};
export const combinedBrowser={
 candidate:'72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800',
 originOnly:'41abd4e953115325a93d27ca639b6ca50a6e72ca057a30a586824eff1763b88a',
 projected:'433f5b29623504bf87271cf7913281c75d7112aa610333360ffa51247e1ba89f',
 requestSha256:'4f3aa68606ad597df2decb931c044baf8c3e5642cdd84754e80ac210572f4c9a',
 seedPath:'build/combined-browser.json',
 boundPath:'build/combined-browser-bound.json',
 projectionPath:'build/publisher-combined-browser-bound.json'
};
export function selectedOrigin(args){
 if(args.length===1&&args[0]==='--combined-browser')return combinedBrowser;
 if(args.length===1&&args[0]==='--shared-browser')return sharedBrowser;
 if(args.length===0)return {candidate,originOnly,projected,projectionPath,
   requestSha256:'59282fac085e04c250426fa37b2b41f48879551cc74d9bba805a331395649935',
   seedPath:'build/combined-live.json',boundPath:'build/combined-bound.json'};
 if(args.length===1&&args[0]==='--issuer-transport')return issuerTransport;
 throw Error('Expected no arguments, --issuer-transport, --shared-browser or --combined-browser');
}

// This installation uses review.test for isolated SDK and browser runs.
export const signingBrowser=Object.freeze({
 seedPath:'build/reader-signing.json',projectionPath:'build/publisher-signing-review.json',
 candidate:'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0',
 projected:'2ba3524f17974a9bb0f27667cfafd13f704c577ff9b037ce17f6a60ace284402',
 kernel:'12244bbecae74e6385d9702e28282fc1227144a280332a7faaa03880d304af4b',
 successor:'1b415fc5c5b602e0fd788b7b32c0f0fbeefa3f525909c76216e3d94f9ebe5cde'
});

export const enrollmentBrowser=Object.freeze({
 seedPath:'build/enrollment.json',projectionPath:'build/publisher-enrollment-review.json',
 candidate:'3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1',
 projected:'f57cd66fc0484dbfad343d9dedc5bc23eb9d638223954d7cc6a046f123135403',
 kernel:'72ab560ee65dbe8b568191ade28d70aeda49b167278ea2a7645dc6cad4cf5ad2',
 successor:'d1e1245dde35046bf170a1e0af78044dbc5e704ee9f462554f5c3eb22967a451'
});

export const combinedEnrollmentBrowser=Object.freeze({
 seedPath:'build/combined-enrollment.json',projectionPath:'build/publisher-combined-enrollment-review.json',
 candidate:'54f2c2b8855bf6203fab0281664bbe036e4db7411da5fc532ac6cda45ca9ce2a',
 projected:'9f5fe4e917bc1ae7415590a79a3d4cae12d88faae2a6f208ed555ca0613c3c95',
 kernel:'9e873e8fcedf64aa34652de0898869c7b446a7a9011800f03ff7fb92b1081dca',
 successor:'44c9ce54c3800737d99f200dcd4eb1ee7e143f1c4130f32ede67e9167e50ede5'
});

export const sharedEnrollmentBrowser=Object.freeze({
 seedPath:'build/shared-enrollment.json',projectionPath:'build/publisher-shared-enrollment-review.json',
 candidate:'5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2',
 projected:'e24d805dc48d7cbecf7556a88c5885ac3d7fe326a3b99eec96cb8a5206bc7bac',
 kernel:'e72323f28ddf4d443b5c849d46477607a189329fbef3b75d85bb4f1706db95ef',
 successor:'bfc5ab5c6f8b0cf91c52dff058462f1a25e6df69baebb441ea2b03cf591f6ead'
});

// Exact review.test images supported by both the provider runner and
// its TLS client. A reviewed installation is not a release verdict.
export const providerImages=Object.freeze([
 signingBrowser,enrollmentBrowser,sharedEnrollmentBrowser,
 Object.freeze({
  seedPath:'build/unsigned.json',projectionPath:'build/publisher-unsigned-review.json',
  candidate:'b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909',
  kernel:'e65233609b577298d17ed592ea2d949101fd632d79363fa2880bef6bb4457365',
  successor:'98ab664e70cdbe2644fef25b11aa4253685149b1711d2c3987eb11434a84c7e1',
  projected:'23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294',
  runtimeAccepted:true
 }),
 Object.freeze({
  seedPath:'build/self-test.json',projectionPath:'build/publisher-self-test-review.json',
  candidate:'9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f',
  kernel:'ad783815b1a1507f1ddcb79b87a1a728be8fc75d1b34b7184c95aa520b573746',
  successor:'8b086403f31d81aef33e072df5f35eb9e6c7c863d5f732917288aeffeb49af4f',
  projected:'1dd64480be4487c779a5d345300a41eca32dd55506b028f63258f3ef864ac27c'
 }),
 Object.freeze({
  seedPath:'build/shared-interactions.json',projectionPath:'build/publisher-interactions-review.json',
  candidate:'7199852d9fb6b197acc9ac00bf8b8a3db9a66ca0572744880a625d6179a3b7c2',
  projected:'c47087a72e27c1c01e5f57c9874e4bd96c84294f13d8c913ce0ec07c407f52d9'
 })
]);

export function providerSelection([flag,seed]){
 if(flag==='--candidate'){
   const match=providerImages.find(p=>p.candidate===seed);
   if(!match)throw Error('Unknown provider candidate');
   return match;
 }
 return new Map([
   ['--reader-signing',signingBrowser],
   ['--enrollment',enrollmentBrowser],
   ['--shared-enrollment',sharedEnrollmentBrowser]
 ]).get(flag);
}

// A provider-only replay cannot authorize an agent successor. Both hashes
// come from the independent assembly on the reviewed installation.
export const operatorImages=Object.freeze([
 combinedEnrollmentBrowser,...providerImages.filter(p=>p.kernel&&p.successor)
]);
