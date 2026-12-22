# Console

The page people use at the Prism address.

**Outputs.** `/index.html`, `/brand-theme.css`, `/manager-app.js` and `/sw.js`.

**Files.** Controls, text, styles, listeners and journeys are declared in `/artifacts/console-ui-model.json`, inside the workspace source. The browser code that carries them out started as these files in [`src/`](../../build/dispatch-model/src/):

- **Actions and rows:** `action-runtime.js`, `row-runtime.js`
- **Compiler and Studio views:** `console-compiler.js`, `graph-editor.js`, `studio-fields.js`
- **What the browser observes about itself:** `journey-runtime.js`, `browser-probes.js`, `diagnostics.js`, `account-journey.js`, `personal-journey.js`

**Belongs elsewhere.** The page shows a decision and must not be the only place that makes it. Permission belongs in [Identity and access](identity.md) and refusal in [Admission and release](admission-and-release.md). The signing and review screens are listed there too.

**Check it.** `verifier/views.mjs`, `verifier/interactions.mjs` and `verifier/intent-contracts.mjs`. Browser tests need a local Chromium.
