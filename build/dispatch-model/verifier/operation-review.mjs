import {graphGuard} from './graph-version.mjs';
export const operationImage='f68290ecd837d1bfa3ca01547acc4a20dd3d4326f0a7b5ee02eb737511b686cf';
export const operationReview={
 policy:'087440a52d3595450718f24893f68f24b77fd21e26900d8c8650aff3423c6201',
 consumer:'6de63d708321a734c8ec5486081cb88c31b17950fce906539ba03ac266694a8a'
};
export const operationGuard=structuredClone(graphGuard);
operationGuard.$equal[1]=operationReview.policy;
export const grantUiImage='5f626c4cd653be5a5c01ea8e9032e3e433224e3485f15c979753ba5e3c3d1f8b';
