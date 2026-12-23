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
export function selectedOrigin(args){
 if(args.length===1&&args[0]==='--shared-browser')return sharedBrowser;
 if(args.length===0)return {candidate,originOnly,projected,projectionPath,
   requestSha256:'59282fac085e04c250426fa37b2b41f48879551cc74d9bba805a331395649935',
   seedPath:'build/combined-live.json',boundPath:'build/combined-bound.json'};
 if(args.length===1&&args[0]==='--issuer-transport')return issuerTransport;
 throw Error('Expected no arguments, --issuer-transport or --shared-browser');
}
