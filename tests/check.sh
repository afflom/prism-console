#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node tests/replay.mjs build/bundle.json
node tests/replay.mjs build/bundle.json --portable
node tests/independent.mjs
node tests/frontier.mjs
node tests/services.mjs
node tests/directory.mjs
node tests/grants.mjs
node tests/studio.mjs
node tests/plane.mjs
node tests/edit.mjs
node tests/testnet.mjs
node tests/dom.mjs
node tests/cache.mjs
node tests/offline.mjs
node tests/interaction-runtime.mjs
node tests/transactions.mjs
node tests/audit.mjs
node tests/creation.mjs
node tests/enrollment.mjs
node tests/browser.mjs
node tests/navigation.mjs
node tests/machine.mjs
node tests/admission.mjs
node tests/rollout.mjs
node tests/onboarding.mjs
node tests/personal.mjs
node tests/handoff.mjs
node tests/flow-journey.mjs
node tests/validator-dependencies.mjs
node tests/pipelines.mjs
node tests/languages.mjs
node tests/runner-integrity.mjs
node tests/spans.mjs
node tests/runtime-claims.mjs
node tests/component.mjs
node tests/component-policy.mjs
node tests/journey-runtime.mjs
node tests/flow-edit.mjs
node tests/flow-engine.mjs
node tests/flow-policy.mjs
node tests/discovery.mjs
node tests/inventory.mjs
node tests/subjects.mjs
node tests/live-transition.mjs
node tests/byte-partition.mjs
node tests/machine-routes.mjs
node tests/artifacts.mjs
node tests/documents.mjs
node tests/onboarding.mjs --testnet
node tests/review-runtime.mjs
node tests/account-readback.mjs
node tests/onboarding.mjs --passkey
node tests/personal-readback.mjs
node tests/scm-readback.mjs
node tests/onboarding.mjs --delegation
node tests/delegation-readback.mjs
node tests/controller.mjs
node tests/issuer.mjs
node tests/views.mjs
node tests/browser.mjs --policy-session
node verifier/standards.mjs --observe
node tests/observation-integrity.mjs
