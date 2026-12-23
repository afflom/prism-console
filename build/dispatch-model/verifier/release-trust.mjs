// Exact rules and callbacks of the later versions of the edge release rules.
// They stay counted as application code until someone else reviews them.
const second={
 rules:'21f71634dc27496f22ad5302bd9824d9e106b0bb818dd9bc4fa27642a5fffd42',
 check:'b16cf720cce4e85bc305fe5d5e5068bae7acc12e0d62a1f603736585eec5b54a',
 helpers:{
 rekorPostJson:[
  ['rekorPostJson','855994d66ddcff9b227a736d6c6c03fe9ed6624510f83e17e6f19bb8a0f03335'],
  ['rekorFetchSortedEntries','596193bf3a287e83832d0e6b217279b028360818b52fd484990db2b960e84260'],
  ['j','e3fcb47ec547e344aa3ee36aa05e752c161a94c65487dee9027a1444eb94828c'],
  ['(anonymous)','5193ddc918e57c1d4fa7e1d475715ee0e4ad9adf4ef3d9a12d1dedf652e51645'],
  ['(anonymous)','57aad4a9a61c29c7c791ef4726b2cb7b63452536beb75f85ba5aedd98e76e8d3'],
  ['(anonymous)','1a2d4d59f8f74a8401cb59e4a13f1f27627dea7a2c420cb66dfeab147e262ec5'],
  ['(anonymous)','62cf683a1da074ea3c3afb0be12df9ca5a9e549274bca7246bb704d891cd2861'],
  ['(anonymous)','1d15a0d9ab115febe6f870b59312bf742011dbfd8d54bc12b065dbfae4e1600e'],
  ['verifyRekorEnvelope','c427e69897a5238503e2a93f47c4789d669ec7e6b1791b4ef798e30b46166e07'],
  ['decodeKernelBundle','939f347a35d27168216b343a11a31c990a94319ad32132d1bf358f4bb53c4874'],
  ['verifyAndDecodeKernelEntry','2b53b5f390e4ebe38e23a960e176ec0f07b7a81bd2536bd966a04c76a89d0d79']
 ],
 DELEGATION_LEDGER_SUFFIX:[
  ['versionAllows','c557113afe7ddbf48e59711ce9e3448201af50b68009effcb332d32092d5cb96'],
  ['(anonymous)','86cd7aa079b4b2a9752d371c6d79fc5aed9bd36fa875be3e06e8c0225bdcabf1'],
  ['(anonymous)','71812f9cb092dc928dc7d3d8c9bcecdf82d70a46a8925333853627390931cc4f'],
  ['(anonymous)','80915be982ca7bef990f05fdd75f5b604d860f0cbad8d2760baa8886f1ea5463'],
  ['firstVerified','ff0533753c3e9513a7bf96d21c4ea36c599aab8c4ee9396da77bb6b61e0303f3'],
  ['recordSigner','b127aee4d941dbcbffe4a6c3e45a5d2d91a27112afa084b0eebe253d02f4b679'],
  ['statementFits','79233b42a27598caeadb56802e6abb830864515dd43137729d94537c226ab2a4'],
  ['resolveDelegatedOperatorKeys','b65092c761172cf1e614b86826f005a2d57d394f756ffdee1101ae045f389ff4'],
  ['(anonymous)','15a721d2253420166048209949936f683822380e822ea7f48709a79b9ed1fca5'],
  ['(anonymous)','eb6330ad8df6f0f106c08839d03a9b3b283f34e565b08793bf5240db2f96f5d0'],
  ['resolveEdgeKernel','843fe5343f086e825d26453679dfaf8b9c3a9ead027fffcb242f0339b9eac760'],
  ['x','7212b96af0a3dce495be5ffda5b706063e61a1dc375a6c328348df846969781d'],
  ['(anonymous)','dd0a0bf0f41aea2bde36d6a39c451444ec508e3b0d136e56e9c389786c26bb16'],
  ['(anonymous)','d463a072a98593513b8ac453585913cf7184389da2f263296838c09d89c7c365'],
  ['(anonymous)','192b105991ec896caffc0b57bdb79ad861a5981e44ef7fb63951205d4ddf5c16'],
  ['(anonymous)','16d9868da6443967a1f4b033237122f5fd16a5c6f8fe440574b634b4d88120ec'],
  ['q','54a37132f7c424ec83633fa50db61bcd808bc520ecd59f45236a71d6c98d9468'],
  ['N','e45e5138682935691d8f8a979cfd40ffd95a3ad79ede953dba4e6e8e8768c0c8'],
  ['(anonymous)','a8cc4f71a3c856c38809cb0d5a95e38a0a49279677dfb9c6975ea3d5aa940f1a'],
  ['head','13dcc66ca896f85e3b24ed5942c33dd09bf9ea2b60d087f777e2918026f4aad1'],
  ['(anonymous)','cda282c8e2e74886c72884b7c8fd1ab7d054c4eff0c78deb704e1517457146d7'],
  ['(anonymous)','4897c2a7436ee1db5ccab3f62d85ae66c0fb93735bfe1279af2d8165616db8da'],
  ['release','86d0ca863b567426eeebab1b447a685cf311d1f3f47732523475a72545d08bf6'],
  ['site','e9ae460a604c060c167a3f3af69d353f3aff39934a7ec2e9213eeea302a7a947'],
  ['resolveChunkedAsset','3eaf83bb75c18064ee5a9d935a353221e8baa12be753e1b29e22517485206bd4'],
  ['(anonymous)','cc0de2bc330b4b8110900419f01163ed297bd4ca3731d119443615ea24cf6877']
 ]
 }
};
// The third version changes two rules and one function. Only a current
// maintainer of the publisher directory counts, and the site needs a digest.
const third={rules:'39693e171aa33bddac0d9178aaea62d57e0955a965664bc63910380a445923e1',check:'b8d164d6ccd98f7e3d8213fbcf02502ddeb02ee36454d526bbf8bf6129b2a58e',helpers:{...second.helpers,DELEGATION_LEDGER_SUFFIX:[
 ['versionAllows','c557113afe7ddbf48e59711ce9e3448201af50b68009effcb332d32092d5cb96'],
 ['(anonymous)','86cd7aa079b4b2a9752d371c6d79fc5aed9bd36fa875be3e06e8c0225bdcabf1'],
 ['(anonymous)','71812f9cb092dc928dc7d3d8c9bcecdf82d70a46a8925333853627390931cc4f'],
 ['(anonymous)','80915be982ca7bef990f05fdd75f5b604d860f0cbad8d2760baa8886f1ea5463'],
 ['firstVerified','ff0533753c3e9513a7bf96d21c4ea36c599aab8c4ee9396da77bb6b61e0303f3'],
 ['recordSigner','b127aee4d941dbcbffe4a6c3e45a5d2d91a27112afa084b0eebe253d02f4b679'],
 ['statementFits','79233b42a27598caeadb56802e6abb830864515dd43137729d94537c226ab2a4'],
 ['resolveDelegatedOperatorKeys','b65092c761172cf1e614b86826f005a2d57d394f756ffdee1101ae045f389ff4'],
 ['(anonymous)','15a721d2253420166048209949936f683822380e822ea7f48709a79b9ed1fca5'],
 ['(anonymous)','eb6330ad8df6f0f106c08839d03a9b3b283f34e565b08793bf5240db2f96f5d0'],
 ['resolveEdgeKernel','bb10d8e9139adf515e56175589164d6ca175aa2c0c258d1a0dfdf1c8a3477dff'],
 ['x','848d27b74ba09f8730265a846ecb2e3d1c4708f178be68605e4c7ab1fe431829'],
 ['(anonymous)','abed516506d992658f70901e064105a375061d01eb85a93c86bbfe4d6ff0202c'],
 ['p','3702b10b73f8cdee500ac5c9aa3e575804bf7bd70555dd56adef22a725724e0b'],
 ['M','b4dd80a8d22b98173ebd691da36f0f7e2fe4d6f35d0e98e294e4c394cb04d6d1'],
 ['(anonymous)','f8df378d6376f6e2dc67fc95aa061ff37677017a1dff82f7bc0d2464d532619f'],
 ['head','7987dc33dedd6ad348797f9fee09dfacf793f4413b043cbdf633654b6290b750'],
 ['(anonymous)','c75a9cf445f0b5fd2adb23fd4a09db5a37fd1ab35ce1e9049cc747f50472bd61'],
 ['(anonymous)','42a75faecf41a5e04b00507129bc493c1fd245d3e5940105497654fcddf02b66'],
 ['release','76cd7bf84eb5a90fa59122392cfe7661c083f7a5541a2c81679509b31934f066'],
 ['site','8172a87c0f041777977a075b5f21bfb11df154b73a1017097da48845a5d38e54'],
 ['resolveChunkedAsset','3eaf83bb75c18064ee5a9d935a353221e8baa12be753e1b29e22517485206bd4'],
 ['(anonymous)','cc0de2bc330b4b8110900419f01163ed297bd4ca3731d119443615ea24cf6877']
]}};
const versions={'prism.release.selection.v2':second,'prism.release.selection.v3':third};
export const active=runtime=>versions[runtime?.releaseSelection?.type];
