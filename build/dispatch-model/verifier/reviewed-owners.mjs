// The top-level functions that hold a callback with an exact reviewed digest.
// A size pass must not touch them.
import {helpers as handoff} from './handoff-review.mjs';
import {helpers as selection} from './release-selection.mjs';
import {active,helpers as trust} from './release-trust.mjs';
import {helpers as signing} from './signing-journey.mjs';
import {surfaceHelpers} from './surface-bindings.mjs';
import {reviewedSiteOwners} from './host-sites.mjs';
export function reviewedOwners(bundle){
 const {runtime}=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 return [...new Set([...reviewedSiteOwners,...surfaceHelpers,'signFrame',...runtime.handoffReview?handoff.map(([name])=>name):[],...runtime.signingJourney?signing.map(([name])=>name):[],...runtime.releaseSelection?Object.values(active(runtime)?trust:selection).flat().map(([name])=>name):[]])].filter(name=>name!=='(anonymous)');
}
