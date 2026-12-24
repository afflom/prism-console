import {graphGuard} from './graph-version.mjs';
export const operationImage='f68290ecd837d1bfa3ca01547acc4a20dd3d4326f0a7b5ee02eb737511b686cf';
export const operationReview={
 policy:'087440a52d3595450718f24893f68f24b77fd21e26900d8c8650aff3423c6201',
 consumer:'6de63d708321a734c8ec5486081cb88c31b17950fce906539ba03ac266694a8a'
};
export const operationGuard=structuredClone(graphGuard);
operationGuard.$equal[1]=operationReview.policy;
export const grantUiImage='5f626c4cd653be5a5c01ea8e9032e3e433224e3485f15c979753ba5e3c3d1f8b';
// Independent review 8012779051. Keep prior reviewed predicates separate.
export const operationSites=[
 ['recordAccountAction','wire','32781bd25ce05443c631b255e4a87842e15d3a9fde778078ab65be1226bfd13d','generic-host',['releaseReview']],
 ['recordAccountAction','checkOperations','5e79bfde4787081fb50cc3634f09def63de39a32102401d6f5dbf0434256033e','generic-host',['releaseReview']],
 ['recordAccountAction','(anonymous)','b55c8f674f5dcd0c78babb74c94e4616f05dc06a40ab67e5cfe8f91311705dda','generic-host',['releaseReview']],
 ['recordAccountAction','(anonymous)','eb244a3e705b4726a79d2444d1640fbad1bf1c4c33d39ae5dcd7b7101413892d','generic-host',['releaseReview']],
 ['recordAccountAction','(anonymous)','530e00b315075bee9a5d4e7aa607501078fea9e621af9fa3ac7fa6d5dd459ae8','generic-host',['releaseReview']],
 ['recordAccountAction','(anonymous)','395b46295f65bd60430c700237c17fac4679caa3c94f91715bb88166b9052dd4','generic-host',['releaseReview']],
 ['recordAccountAction','(anonymous)','36ad329484219927eb6ee916fb32664b7360ce88f8e1d8bb8ace34ea183db8dd','generic-host',['releaseReview']],
 ['recordAccountAction','(anonymous)','43f1ebdd28e7ecd7d2a88d16259ab4ec1ffa60f784c6dc8dba4092ecd7947139','generic-host',['releaseReview']],
 ['recordAccountAction','(anonymous)','8df1e53ae33e3abd66317a1182d71ef606c5f2cb075631c547e53417f1534dc2','generic-host',['releaseReview']]
];
