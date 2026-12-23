# J-28 summary controls

Run from `build/dispatch-model` with the #8 `--browser-checks` build
and Chromium. The runner intercepts the page's requests and serves a
disposable installation from the supplied file. It never changes the
bundle or calls a live identity provider.

```sh
file=build/browser-checks.json
for mode in normal stale-summary missing-summary
do
  set --
  if [ "$mode" != normal ]; then set -- "--$mode"; fi
  node --max-old-space-size=2540 tests/measurement-browser.mjs "$file" "build/$mode.json" "$@"
done
node tests/measurement-controls.mjs "$file" build/normal.json build/stale-summary.json build/missing-summary.json
```

Chromium 151.0.7922.34 ran on
`e57a85288b203d10ac9c9925b7ec60c2684595d33040efce5846fafdefc47009`.
The unaltered run agreed with its parent `fa54bf64` on all 26
public probes. J-14 failed the cross-system identity check on both.
The other 25 passed.

Both controls start from a real local worker reply matching the 12
summaries in the snapshot. The first adds an obsolete version to the
reply metadata without changing any rows. The second removes one row
without introducing an obsolete version. Both made only J-28 fail
its `clean` condition. The comparison rejects a missing control,
a browser or image mismatch, reordered probes and any other result
change. This tests the public probe only. The complete journey also
requires real provider and account evidence.
