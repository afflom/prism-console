export const grantPolicy={
 "rules": "e11f9407af91be857c5af9798b9546822cd07a8bf01abad7b2cf75919795962c",
 "helpers": {
  "transactGrant": "1179bc7fe340ada9cd76c45df1382bb87af7e66b59bc9ee15653ebce0ea9fe9e",
  "openGrant": "da29f510b503889276bc8b017874b5b689b7de148d2739b80708d01ca2b9ea45"
 },
 "guard": "3f47d0c5f0191f936c772f64026d6fb1bc8973c81d931bcdb402b03567bea86b"
};
// Independent review 8012555957. The separate secret predicate retains its own pin.
export const grantSites=[
 ['ISSUER','transactGrant',grantPolicy.helpers.transactGrant,'generic-host',['transactGrant']],
 ['ISSUER','(anonymous)','c0a816f192d8d4862ae3b8bd87d6c2dace0071e28e5a7fa5ec024212d4a08ce4','generic-host',['transactGrant']],
 ['ISSUER','openGrant',grantPolicy.helpers.openGrant,'generic-host',['openGrant']],
 ['ISSUER','denied','25de3366fec520f5c3795005bad4471b7c55fd5338ee37b4811efe0672a9faeb','generic-host',['openGrant']]
];
