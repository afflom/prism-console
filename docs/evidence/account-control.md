# Account and assistant rules in an editable model

`delegationResults` holds the assistant check, the identity removal, the account rows and the
profile fields. Its texts, requests, checks and rows were code. They are now in
[one model](../../build/dispatch-model/models/account-control.json) that Prism projects into the
console. What the user sees and what is sent stays the same.

| Image | SHA-256 | Bytes | Left for both documents |
|---|---|---|---|
| Before, [release-trust](release-trust.md) | `312b87db…` | 8,344,480 | 44,127 |
| After, `--account-control` | `d6caf937…` | 8,356,155 | 32,452 |
| With the latest [release rules](release-trust.md#latest-rules), `--account-eligibility` | `9a4b1579…` | 8,355,807 | 32,800 |

Both evidence documents need 29,535, so they still fit, with 3,265 to spare in the last image.

Files: [code](../../build/dispatch-model/src/account-control.js),
[transform](../../build/dispatch-model/bootstrap/account-control.mjs),
[pins](../../build/dispatch-model/verifier/account-control.mjs),
[test](../../build/dispatch-model/tests/account-control.mjs), [report](account-control.json).

## What can be edited

`setProfilePhotoSize` sets the side of a stored profile photo, 96 to 320 pixels. The compiler
refuses 5 values outside that and 6 changed rule sets, such as an operator as the test
assistant or no check on the account's owner. Everything else in the model is fixed on purpose.

## Proof

- **Same behavior:** 8,000 random cases of 13 kinds, with failed, changed, late and duplicate
  replies. Requests, writes, rows, messages and results equal those of `312b87db`.
- **Every rule matters:** change any of the 280 rules and values in the model, and some case differs.
- **Edits work:** a release compiled with 256 pixels draws the photo at 256.
- **Changes are caught:** each of the 24 functions was changed in the library and in the
  served file, and the release review refused every one.
- **The release still works:** both engines reproduce the image and pass 86 staging checks each.
  #31's ownership checks (37 and 26, at `a945f6c5`) pass. #30's journey passes on both engines on a private copy (`8208e8eb…`).
- **Not run:** Chromium, and a live identity provider or assistant.

The three rules I dropped (`status 200` twice, `passed` once) could never decide: another rule of
the same step already refuses those cases.

## For the reviewer

The group stays open. It had 43 callbacks and has 59, because shared lookups are now small
functions of their own. Please check the decisions in **bold**: they are still code.
Hashes are in the report.

| Function | Callbacks | Kind | What it does |
|---|---|---|---|
| `accountIs` | 1 | generic | Looks a named rule up in the model |
| `accountStep` | 1 | generic | Stops with the model's own error if a rule of the step fails |
| `accountText` | 1 | generic | Fills a text of the model |
| `accountView` | 3 | generic | Draws one row of the model and binds its button |
| `accountList` | 2 | generic | Draws a list, or its empty row |
| `accountRole` | 1 | generic | Shows a role by its label |
| `accountLocked` | 1 | state | **True without an unlocked key.** Used to disable the revoke button |
| `linkedRows` | 2 | state | The linked identities, or none if the account has no list |
| `delegatedQuery` | 1 | transport | One request with the test bearer: no cookies, cache or redirect, and the model's timeout. **Any status but 200 must be a refusal without data** |
| `readOwnAccount` | 1 | state | Reads the account and applies the `current` rule |
| `markContact` | 2 | state | Remembers that a contact was added, for the readback |
| `markLinked` | 2 | state | Remembers one verified link and a digest of its token |
| `unlinkOidcIdentity` | 8 | order | **Order of the removal:** read, check the live session, check the owner again, write, check what came back, then prove the old session is refused |
| `testTemporaryAssistant` | 8 | order | **Order of the test:** new key, add, read as the assistant, try a foreign namespace, always revoke, then prove the refusal. The check for “still active” (`held`) is code |
| `observeDelegation` | 3 | order | Reads the account again and applies the rule for that receipt |
| `registerAssistantToAccount` | 2 | state | **Replaces an assistant that has the same name or the same key.** An unknown role becomes the first in the model |
| `generateAndRegisterAgent` | 1 | browser | Makes a key pair, registers it, then downloads it once |
| `setOnboardingStep` | 1 | browser | Selects one setup tab |
| `change listener` | 1 | browser | Remembers who changed the audience choice |
| `restoreAudience` | 1 | state | Keeps an unsaved choice only for the same account |
| `renderOnboardingWizard` | 2 | browser | Fills empty fields and draws the model's lists |
| `renderProfileFields` | 3 | browser | Fills the profile form and its preview |
| `handleAvatarFile` | 3 | browser | Crops to a square of the model's size |
| `renderAccountView` | 7 | browser | Draws keys, claims, links and assistants |
| `loadConnectedAgents` | 1 | state | Reads assistants. **A failed read shows none**, as before |

To run it: `node tests/account-control.mjs` in `build/dispatch-model`, about four minutes. It needs
`build/release-trust.json` and `build/account-control.json` from `bootstrap/measured-profile.mjs`.

## Register assistants from a current account

On the combined editor `263051a0`, two tabs start with the same empty
agent list. One registers Alpha. The second registers Beta from its
cached list. A fresh MCP read returns only Beta on both engines.
The account update replaces the list, so the second tab signed an
update that silently dropped Alpha.

The [v2 registration rules](../../build/dispatch-model/models/assistant-registration.json)
apply to the [registration adapter](../../build/dispatch-model/src/assistant-registration.js).
Read the authenticated owner's current account before constructing the
replacement. Retain unrelated entries. Replacing an alias or key is
allowed only when the matching row is unchanged from the tab's own
snapshot. Require the same active account and the complete expected
list in the response before showing success. Generated credentials also
require the same active account across key generation and download.

From `build/dispatch-model` with the [combined editor](workspace-editor.md)
at `build/transaction-editor.json`, start with no `build/assistant-registration.json` file.

```sh
node --max-old-space-size=2016 bootstrap/measured-operands.mjs --assistant-registration
node tests/assistant-registration.mjs
node --max-old-space-size=2140 tests/assistant-projection.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/assistant-registration.json
```

The installer uses an intermediate compiler to apply the revised
account policy guard before switching to v2. Only the final build,
`fa54bf64519aa05e8b8da02f3f96afeeff6dd18fb6952ad5df5052d95fe7c0dc`,
is the test subject. Its worker source matches the parent. It takes
8,344,361 bytes, leaving 44,246 before attaching release evidence.

The regression test runs the served console functions with separate
page state, real disposable signatures and a simulated ledger. It
substitutes the rendering, download and storage APIs. Both engines
returned Alpha and Beta after restarting the kernel. Unseen alias
and key collisions, missing agent lists, revoked or mismatched accounts,
a locked session and an identity change during key generation all
failed before publication. Replacing a known key and generating a new
assistant worked. A damaged response after a successful write allowed
neither a success message nor a download. It did not undo the write.

The two engines generated identical bytes and passed all 86 staging
checks each. The verifier rejected changes to both registration
functions in the library and served module together. The verifier and
native compiler refused four substitutions to the account model.

This addresses an already stale page. Two writes racing between the
fresh read and publication still require concurrency control at the
ledger. All 59 account callbacks remain open for independent review.
The new image receives no automatic transfer of the parent’s review.

### Independent registration review

After generating assistant-registration, run the following in build/dispatch-model.

```sh
node tests/registration-review.mjs
node tests/assistant-registration.mjs
node tests/assistant-projection.mjs
```

I compared the two emitted registration functions on fa54bf64 with
an independent roster calculation. The test enumerates subsets of
three assistants in the cached and current account. It varies changes
to the first current entry and tries each combination of alias and
public key, including a previously unused value for each. A replacement
requires an exact copy of every conflicting current entry in the cache.
Unrelated entries must survive in order. The test checked all 2,672
permitted updates and 1,424 refusals. The refusal path never called
the writer. Eight generation scenarios cover a locked session, key
changes across asynchronous operations, a bad receipt and success.
Only the successful case downloaded anything.

The independent test uses simulated storage and keys. The signed ledger
test separately reproduced the loss of Alpha after Beta registered
from a stale page on 263051a0. Both engines retained Alpha and Beta
on fa54bf64. Both paired adapter changes and four altered models
failed verification. Registration still depends on a read before the
write. These tests do not establish atomicity against changes between
the read and commit. The two functions still implement application
decisions and remain in the inventory.

### Registration with the issuer profile

Run after issuer-requests. Use the same scratch issuer test described
in [isolated identity](isolated-identity.md) with issuer-registration
linked as build/bundle.json.

```sh
node bootstrap/measured-operands.mjs --issuer-profile
node tests/issuer-requests.mjs --issuer-profile
node bootstrap/measured-operands.mjs --issuer-registration
node tests/registration-review.mjs --issuer-registration
node tests/assistant-registration.mjs --issuer-registration
node tests/assistant-projection.mjs --issuer-registration
node tests/composed-review.mjs --issuer-registration
node --expose-gc tests/stage.mjs --bundle build/issuer-registration.json
```

On ac6c127e the worker uses the checked discovery fields for scope,
grant, response type, response mode and challenge method. Authorization
and code redemption now use the same nonce limit. The signing interface
retains its independent restriction to openid. Eight substituted reads
failed verification.

Adding registration produced d119b883 at 8,347,235 bytes, leaving
41,372 before evidence. Both engines reproduced the original Beta-only
result on ac6c127e and retained Alpha and Beta on d119b883. The 4,096
roster and eight generation cases gave the same counts as fa54bf64.
Chromium exercised consent with both signing algorithms and 25 refused
requests. Each engine passed 86 stage checks.

The composed review compared unchanged owners, checked 106 browser
and 57 worker sites and refused every relocation. It also rejected
38 fixed release field changes. On these exact bytes 337 callbacks
are generic and 572 remain in 17 nonempty application groups.
