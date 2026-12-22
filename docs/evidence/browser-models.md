# Browser interactions in the contributor workspace

The [decision inventory](browser-inventory.md) covers the emitted controller, including callbacks nested inside other functions. The [run record](browser-models.json) contains the model edit, bundle and output digests, and observations from Chromium. The browser used an isolated local fixture with a disposable maintainer identity. The test intercepted requests to the Prism origin and ran them in the local kernel. No hosted account or release was changed.

## Reproduce

From the repository root with Node 22.23.2 or later and Chromium installed, run

```sh
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
CHROMIUM=/usr/bin/chromium node tests/browser-decisions.mjs --route
node verifier/browser-report.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/browser-child.json
```

Set CHROMIUM to the system executable or omit it to use Playwright's installed browser. The run writes the installed parent, edited child, decision inventories and run record under the compiler's build directory. The contributor seed and its baseline build stay reproducible.

## Changes under review

The [interaction model](../../build/dispatch-model/models/browser-decisions.json) supplies form modes, workspace actions, destinations, onboarding panels and postconditions. The [display model](../../build/dispatch-model/models/browser-display.json) supplies installed items, home and dock exclusions, media classification, reader fields, schema templates and proposal display rules. The installer binds both into the workspace UI model. The Testnet name input now enters the workspace flow through a declared event. The event menu contributes its value to the same invocation. The adapter still checks direct user input, account state and receipt integrity.

The inventory counts 3,621 syntactic decisions in the seed and 3,618 in the child. Those include logical expressions, optional chains, conditionals, switch arms, loop tests and default arguments. An expression that now reads a model field still counts as a decision. The 814 predicates in generated driver sections are attributed separately. The other 2,804 predicates are indexed by enclosing operation, with source positions, nested scope and relevant model inputs. The index distinguishes the library implementation from its model inputs. For example, the workspace driver reads the form and action plan, checks the receipt, and displays the result. Input checks and rendering still run in the driver. The inventory is static and makes no claim of full branch execution.

## Behavior and refusal checks

The browser opened Explorer with a click and with Enter after separate reloads. In the compiler workspace the tester selected the route form for `home-open-explorer-btn`, entered `testnet` and previewed it. The preview reported the same bundle digest as submitting the form through MCP. Reset restored the title form. After loading the generated child, both activation methods selected Testnet and made its panel visible.

The verifier independently renders the document and stylesheet, projects controller sections, and checks the event graph against parsed DOM targets and services. It checks 193 controls, 163 static bindings, 33 dynamic bindings and 67 flows. It rejected a removed home target, a changed CSS declaration and a replacement of the drawer-open callback by the close callback. The fixed controller parts have a separate digest pin. The edited child passed 86 native and 86 portable staging checks.
