// These receipt-model installations share the named Testnet workflow. Each
// bootstrap is independently checked against its own predecessor.
import {guardInstallation} from '../verifier/testnet-browser-guards.mjs';
import {resultInstallation} from '../verifier/testnet-result-model.mjs';
import {editorInstallation} from '../verifier/testnet-receipt-editor.mjs';
import {caseInstallation} from '../verifier/editor-cases.mjs';
import {cursorInstallation} from '../verifier/testnet-cursors.mjs';
import {recordInstallation} from '../verifier/record-authoring.mjs';
import {coverageInstallation} from '../verifier/standards-coverage.mjs';
import {witnessEditorInstallation} from '../verifier/witness-policy-editor.mjs';
import {onboardingInstallation} from '../verifier/onboarding-receipts.mjs';
const profiles=[
 {name:'testnet-concurrency',parent:'handoff-files',installation:'205bccb9e6cbc38425898f9fb941e44a3a0dcb15a1a590c53ebf149814294de3'},
 {name:'onboarding-receipts',parent:'witness-policy-editor',installation:onboardingInstallation},
 {name:'witness-policy-editor',parent:'standards-coverage',installation:witnessEditorInstallation},
 {name:'standards-coverage',parent:'record-authoring',installation:coverageInstallation},
 {name:'record-authoring',parent:'testnet-cursors',installation:recordInstallation},
 {name:'testnet-cursors',parent:'editor-cases',installation:cursorInstallation},
 {name:'editor-cases',parent:'testnet-receipt-editor',installation:caseInstallation},
 {name:'testnet-receipt-editor',parent:'testnet-result-model',installation:editorInstallation},
 {name:'testnet-result-model',parent:'testnet-browser-guards',installation:resultInstallation},
 {name:'testnet-browser-guards',parent:'recording-input',installation:guardInstallation}
];
export const guardProfile=profiles.find(({name})=>process.argv.includes('--'+name));
