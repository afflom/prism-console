# Shadow genome

A short memory of mistakes this repository has already made and fixed, so the next contributor can look here before repeating one. Each entry comes from the public record, meaning a merged pull request, a review comment or a document in this repository. Entries are about the work and never about a person.

Reading it takes a few minutes. Adding to it is welcome and never required.

## 1. The layout was read from the template

**What happened.** The published kernel interface gave 242 memory pages. The generated kernel has 269. The figures had been read from the runtime library, which is a template that generation then extends. ([#1](../../../pull/1#discussion_r5021859382), [#3](../../../pull/3#discussion_r5021888837), fixed in [#43](../../../pull/43))

**What catches it now.** `verifier/emitted-boundary.mjs` reads the generated Wasm itself.

**Watch for.** A fact about a build that was taken from one of its inputs.

## 2. A failed compile was served as a cached result

**What happened.** The preview cache recorded its keys before the compiler had succeeded. After one failure, a retry reported 772 hits and returned an empty preview. ([#7](../../../pull/7#discussion_r5021904228), fixed in [#42](../../../pull/42))

**What catches it now.** `tests/preview-cache.mjs` runs on every pull request.

**Watch for.** Anything stored before its result has been checked, and a hit count used as proof that work was reused.

## 3. "No requests sent" was taken as "nothing changed"

**What happened.** Tests of refused edge requests counted outside fetches. The edge can also write to a cache or a ledger and sign a draft, and none of those is a fetch. ([#3](../../../pull/3#discussion_r5021888847), fixed in [#43](../../../pull/43))

**What catches it now.** `tests/edge-effect-probes.mjs` watches those paths, and a deliberate write proves that it can see one.

**Watch for.** A test for "no effect" that has never been shown an effect.

## 4. A handler that returned was counted as one that worked

**What happened.** Contracts for 12 actions and 24 row actions only asked that the handler finish. One that did nothing would have passed. ([#24](../../../pull/24#discussion_r5022485384), fixed there and extended in [#44](../../../pull/44))

**What catches it now.** `tests/intent-effects.mjs` refuses settling alone for all 86 contracts. In the browser, 45 of them are also compared with a build whose handlers do nothing. The other 41 are listed as not driven yet in the [evidence](evidence/intent-contracts.md).

**Watch for.** A check that would still pass if the feature did nothing.

## 5. One entrance refused what another accepted

**What happened.** This one has come back in three forms.

- The [1.51.0 audit](Prism-Console-Audit-1.51.0.md#admission-failures) found an unregistered pattern that GraphQL rejected and Testnet allowed.
- Studio refused text in a number field while the server admitted it. ([#20](../../../pull/20#discussion_r5022481235))
- A separate comparison refused releases with missing or reordered parts while the service let them through. (fixed in [#45](../../../pull/45))

**What catches it now.** `tests/admission-parity.mjs`, `tests/studio-types.mjs` and `tests/staging-inventory.mjs`. Each checks a rebuilt bundle, so the first build does not carry these fixes yet.

**Watch for.** A rule that exists only in the page or only in a test. Put it in [admission](architecture/admission-and-release.md) and let the others read it.

## 6. A total was turned into a list

**What happened.** An archived report said that 29 defects were tested and did not name them. The first 29 names from the current list were filled in. ([#26](../../../pull/26#discussion_r5022293596), corrected there)

**What catches it now.** The [reconciliation](evidence/testnet-witness.md) keeps the old totals as counts and marks their cases as unknown.

**Watch for.** Detail in evidence that its source never gave. "Unknown" is a good answer.

## 7. A recovery test never lost anything

**What happened.** The test for reopening private work used a second kernel that shared the first one's memory, keys and ledger. It would have passed even if a signed-in person had lost access. ([#15](../../../pull/15#discussion_r5022257963), fixed there)

**What catches it now.** `tests/private-revisions-recovery.mjs` uses separate processes, storage on disk and a fresh sign-in.

**Watch for.** A recovery, restart or handover test in which both sides share state.

## 8. Repeated text used up the room for evidence

**What happened.** Bundles have a fixed size limit. On one development build, a two-edit successor had no room left for the required standards rows. ([release decision](../BOOTSTRAP.md#current-minimum-runtime-trial-on-22-december-2026)) A later installer found the same diagnostic tables written out several times and moved them to one shared copy. (`bootstrap/handoff-files.mjs`)

**What catches it now.** The compiler refuses a bundle over the limit, and several installers check the size too. Neither one warns you early.

**Watch for.** A change that fits alone and leaves little for the next one. Give the remaining bytes in the pull request.

## Adding an entry

Copy the shape above: what happened, what catches it now, what to watch for. Link the public record. Wait until the fix has merged, so that an open review stays in its own pull request. Leave out names, credentials and private records.
