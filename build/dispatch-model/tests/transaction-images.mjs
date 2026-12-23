import assert from 'node:assert/strict';
export const pins={
 'issuer-browser-checks':'5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757',
 'issuer-registration':'d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56',
 'issuer-requests':'493f4ccdb15df8adb865e6ff8ceef0baf6f517ef04a2ab473e2efef14062453e',
 'transaction-editor':'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e',
 'directory-decisions':'ff4f333d34b21409935cb044a7e9d9a1e13d47e7aca072b83003346fd8dcc08c',
 'directory-transaction':'36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de',
 'identity-observations':'99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354',
 'handoff-transaction':'1b67562fdfb03ce257154b2e1ae71c517302b4833ea36176a16c2531d5a600b1'
};
const names=['handoff-transaction','directory-transaction','transaction-editor','issuer-requests','issuer-registration','issuer-browser-checks'];
const selected=names.filter(name=>process.argv.includes('--'+name));
assert.ok(selected.length<=1,'Choose one transaction image');
export const transaction=selected[0];
