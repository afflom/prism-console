# Browser graph successor policy

The [version rule](../../build/dispatch-model/models/graph-version.json)
selects a three-part decimal version, the component to advance, the
increment and the trailing reset. The release compiler projects the
whole policy into statementChecks and checks its canonical digest.
The parser still requires canonical nonnegative safe integers and a
strict successor. The first graph step from 1.52.0 uses the modeled
default. Only later graph steps use the increment.

From build/dispatch-model with combined-enrollment.json at 54f2c2b8
and a fresh output, run

```sh
node bootstrap/measured-operands.mjs --graph-version
node tests/graph-version.mjs
node tests/graph-version.mjs --compiler
node --expose-gc tests/stage.mjs --bundle build/graph-version.json
```

Native and portable builds matched at 8,159,745 bytes with SHA-256
`a22463b2f9adeeeadb87bcf6c51e3ecf376161f0483815ae0b265e9d3416c190`.
Both passed 17 chunks and 86 staging checks. All 12,013 outcomes
matched the earlier browser, including invalid components, leading
zeroes, overflow and 1.2147483647.0. Both engines rejected all four
policy changes. A stale compiler check also failed. Both SCM and MCP
required an explicit kernel target. Neither path used the graph
fallback for the first artifact upgrade. This does not change the
kernel's numeric range or establish publisher admission.

The verifier retained all 704 reviewed sites on the parent at 61fe41a.
The 110 open sites include releaseReview, checkVersion, parse and
graphTarget. The separate shared input 5c182ab6 is unchanged.
