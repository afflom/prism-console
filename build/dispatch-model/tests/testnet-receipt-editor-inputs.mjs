export {editorInstallation as installation} from '../verifier/testnet-receipt-editor.mjs';
export const compareSource={op:'requireTestnetMatch',control:'builtSource',value:'reviewedSource'};
export const compareParent={op:'requireTestnetMatch',control:'builtParent',value:'reviewedParent'};
