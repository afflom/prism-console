# Audio on the disposable peer slot

The original peer slot returned 404 for `/media/layers.mp3` even though
the reviewed c20e5ee7 image contains the file. The opt-in media package
exposes that single asset from the pinned image on the isolated origin.
The regular package, issuer routes and stable installation remain unchanged.

Follow [the profile instructions](profile-onboarding.md) through the
profile rebuild. From build/dispatch-model run

```sh
node bootstrap/package-slot.mjs build/peer-media --model-media tests/peer-origin.json ed00076989cfd21b0984fd548962efbc6997f37fc5d27f404c0be99f09ef0dc8 "$JOURNEYS/build/profile-visibility.json" c20e5ee75a3d5b0e4c9d822d28be4d544ca39c08006cb75b3850fffb2af9745e c8f6ec0e899e4ca1c87d7e86b87e54603d0280c9fd9bcbb68d30fea17d4b8658
node tests/slot-peer.mjs build/peer-media --profile-fix --media
```

Manifest SHA-256 is `95223921313a975092d6ef535afe76bde06728fddb6643d16b5a4fbd51a7910c`.
GET returned the packaged bytes, HEAD returned only metadata, both carried the
installation ledger header, POST returned 405 and an unknown suffix returned 404.

For the full browser run, use #27 at 5f620e8 for JOURNEYS, including
its profile rebuild. Set CHROMIUM to the browser executable and run

```sh
node tests/slot-peer.mjs build/peer-media --browser --capture "$JOURNEYS" --onboarding --profile-fix --media
```

The [Chromium 156 run](profile-media.json) passed 14 journeys in 28
separate contexts. The audio URL uses the stable hostname in the catalog.
The browser test intercepts that one URL, retrieves it from the local
slot and verifies the whole body against the image before playback.
Other external navigation requests are blocked. The compiler receipt
matched the bundle, source and kernel. Every removed receipt failed
its own journey. 23 journeys remain incomplete on this disposable ledger.
