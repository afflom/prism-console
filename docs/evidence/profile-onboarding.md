# Private profile and recovery

Run from build/dispatch-model with JOURNEYS pointing to the corresponding directory of #27 at 44a1678. Use the peer-v2 package documented for peer onboarding as input. Set BRIDGE to this checkout's build/dispatch-model.

```sh
(cd "$JOURNEYS" && node bootstrap/profile-visibility.mjs "$BRIDGE/build/peer-v2/publisher-testnet.json" && CHROMIUM=/usr/bin/chromium node tests/visibility-race.mjs "$BRIDGE/build/peer-v2/publisher-testnet.json")
node bootstrap/package-slot.mjs build/peer-profile --model tests/peer-origin.json ed00076989cfd21b0984fd548962efbc6997f37fc5d27f404c0be99f09ef0dc8 "$JOURNEYS/build/profile-visibility.json" c20e5ee75a3d5b0e4c9d822d28be4d544ca39c08006cb75b3850fffb2af9745e c8f6ec0e899e4ca1c87d7e86b87e54603d0280c9fd9bcbb68d30fea17d4b8658
CHROMIUM=/usr/bin/chromium node tests/slot-peer.mjs build/peer-profile --browser --capture "$JOURNEYS" --onboarding --profile-fix
```

The manifest starts with f6774b79. The first four journeys passed three times on Chromium 156. The expanded run adds independent action and readback contexts for J-01, J-03, J-15 and J-19. Each context also reads the same workspace through GraphQL so static navigation alone cannot satisfy ledger checks. The attached profile-onboarding.json records one run. Ledger identities are disposable. Each run uses synthetic authorities and a local checkpoint witness. No publisher installation was verified. The older peer-onboarding.json predates the privacy race regression test and cannot establish reliable persistence. This fixed image covers eight journeys and leaves 29 incomplete.
