# First-upgrade staging control

Use this synthetic distribution only with the disposable directory and
in-memory ledger in tests/parent-staging.mjs. Its runtime flags, standards
and capability results are fixture data. Never publish this image or use
these receipts as evidence for stable activation.

Start in build/dispatch-model with the combined view dc37ea01. Set REVIEW
to the absolute path of #38 verifier/stable-release.mjs. The fixture uses
the exact candidate transformation from #8 at 43b4f11a.

```sh
cat >build/parent-control.mjs <<'JS'
import {readFileSync,writeFileSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
const b3=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const uiPath='/artifacts/console-ui-model.json';
JS
git show 43b4f11ade5a49cc04e9a7715845ff9adbff3296:build/dispatch-model/tests/staging-inventory.mjs |
  sed -n '/^function makeCandidate(baseRaw)/,/^}$/p' >>build/parent-control.mjs
echo "writeFileSync('build/publisher-parent-control.json',makeCandidate(readFileSync('build/publisher-combined-view.json')));" >>build/parent-control.mjs
node build/parent-control.mjs
node tests/parent-staging.mjs "$REVIEW" --parent-control
```

The test pins the resulting image independently of the release images.
The [staging report](parent-staging-122632bf.json) covers the initial 397
receipts before any proposal exercise. Only the isolated control allows
#38 to exercise additional requests against the same fixture directory.
