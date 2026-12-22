#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node tests/replay.mjs build/bundle.json
node tests/replay.mjs build/bundle.json --portable
node tests/independent.mjs
node tests/frontier.mjs
node tests/delta-paths.mjs
node tests/delta-paths.mjs --quick
node tests/services.mjs
node tests/directory.mjs
node tests/grants.mjs
node tests/studio.mjs
node tests/plane.mjs
node tests/edit.mjs
node tests/draft-seal.mjs
node tests/client-url.mjs
node tests/payload.mjs
node tests/drivers.mjs
node tests/bindings.mjs
node tests/driver-register.mjs
node tests/expressions.mjs
node tests/actions.mjs
node tests/generation.mjs
node tests/replacements.mjs
node tests/media-network.mjs
node tests/row-effects.mjs
node tests/worker.mjs
node tests/inputs.mjs
node tests/ranges.mjs
node tests/contexts.mjs
node tests/layouts.mjs
node tests/plans.mjs
node tests/operands.mjs
node tests/domains.mjs
node tests/entry.mjs
node tests/dispatcher.mjs
node tests/exchange.mjs
node tests/response-routes.mjs
node tests/anchors.mjs
node tests/ingress.mjs
node tests/namespace.mjs
node tests/ledger.mjs
node tests/gateway.mjs
node tests/release-artifact.mjs
node tests/restore.mjs
node tests/workspace-read.mjs
node tests/workspace.mjs
node tests/relay.mjs
node tests/stage.mjs
node tests/graphical.mjs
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
node tests/browser.mjs --probes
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
node tests/word-rules.mjs
node tests/markup.mjs
node tests/response.mjs
node tests/mcp-dispatch.mjs
node tests/graphql-runtime.mjs
node tests/adapter-origins.mjs
node tests/permit.mjs
node tests/permit-transport.mjs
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
node tests/standards-status.mjs
node tests/capability-replay.mjs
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
node tests/fixture-snapshot.mjs
node verifier/standards.mjs --observe
node tests/observation-integrity.mjs
