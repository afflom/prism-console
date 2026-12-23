import {successorOwners} from './served-successor.mjs';
// The top-level functions that hold a callback with an exact reviewed digest.
// A size pass must not touch them.
import {helpers as handoff} from './handoff-review.mjs';
import {helpers as selection} from './release-selection.mjs';
import {active} from './release-trust.mjs';
import {helpers as signing} from './signing-journey.mjs';
import {reviewedIssuerFunctions} from './issuer-pages.mjs';
import {surfaceHelpers} from './surface-bindings.mjs';
import {readbackSiteOwners,orderedSiteOwners,streamCollectionSiteOwners,reviewedDirectoryOwners,reviewedEffectOwners,reviewedSiteOwners,reviewedViewOwners} from './host-sites.mjs';
export function reviewedOwners(bundle){
 const {runtime}=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const directory=runtime.directory?.decisions?reviewedDirectoryOwners:[];
 const effects=runtime.directory?.decisions&&runtime.edgeEffectPolicy.routes?reviewedEffectOwners:[];
 const readers=runtime.interop?.exchange?['exchangeFacts','identityFacts','peerAddress','spelled','elsewhere']:[];
 const issuer=runtime.issuer?.pages?['issuerText','issuerKeys',...reviewedIssuerFunctions.map(([name])=>name)]:[];
 const browsing=runtime.browsing?[...reviewedViewOwners,...runtime.browsing.flows?orderedSiteOwners:[],...runtime.browsing.stream?.groups?streamCollectionSiteOwners:[]]:[];
 const view=bundle.assets['/manager-app.js'].bodyText.includes('config.display.platform')?['loadPlatformData','loadSchemaStudio','renderStudioFields']:[];
 return [...new Set([...runtime.journeyReadback?readbackSiteOwners:[],...view,...issuer,...browsing,...reviewedSiteOwners,...readers,...directory,...effects,...bundle.assets['/manager-app.js'].bodyText.includes('admittedSuccessors')?successorOwners:[],...surfaceHelpers,'signFrame',...runtime.handoffReview?handoff.map(([name])=>name):[],...runtime.signingJourney?signing.map(([name])=>name):[],...runtime.releaseSelection?Object.values(active(runtime)?.helpers??selection).flat().map(([name])=>name):[]])].filter(name=>name!=='(anonymous)');
}
