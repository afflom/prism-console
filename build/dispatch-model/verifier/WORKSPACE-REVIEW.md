# Review a private Prism revision

The reviewer needs the approved installation SHA-256 and the author's immutable private revision reference. Obtain the installation pin independently of the endpoint under review. Configure `PRISM_MCP_URL` for the intended HTTPS workspace and provide its account bearer and private draft key in `PRISM_ACCESS_TOKEN` and `PRISM_DRAFT_KEY`.

The package runs on Node.js with its locked dependencies. The independent core and component assemblers use a digest-pinned WASI build of wasm-tools with in-memory standard streams. Install the dependencies in the extracted package directory with `npm ci --include=dev --ignore-scripts --legacy-peer-deps`. The integration check used Node.js 22 and wasm-tools 1.258.0.

Run the command with the names in angle brackets replaced by the actual values.

```sh
node verifier/workspace-revision.mjs <trusted-installation-sha256> <revision-reference>
```

To check a successor built on a running named Testnet, supply its name and the ledger head you reviewed. The private revision must contain the selected compiler's edits followed by the edits for the successor.

```sh
node verifier/workspace-revision.mjs <trusted-installation-sha256> <revision-reference> --testnet <name> <reviewed-head>
```

The reviewer checks the selected owner's private checkpoint, independently rebuilds both distributions, and asks the specified Testnet to compile the successor edits. It compares the returned bytes and reads the selection again before reporting. A stopped instance, a changed head, or different release bytes fails review. This checks the authenticated workspace's response to those calls. A publisher-backed execution attestation requires separate evidence. Evidence arguments can follow the Testnet name and head.

### Use the frozen assembler from Prism

An owner can install the frozen assembler once in a private workspace. Set `PRISM_MCP_URL`, `PRISM_ACCESS_TOKEN` and `PRISM_DRAFT_KEY` for the intended Testnet. From the package containing the tool, run:

```sh
node verifier/install-assembler.mjs
```

The command writes the compressed tool in sealed parts and returns its immutable reference after the index is durable. A fresh reviewer can use that reference with the smaller package produced by `sh verifier/package-workspace-review.sh --from-workspace`. Supply `--assembler` after any lineage and Testnet options.

```sh
node verifier/workspace-revision.mjs <trusted-installation-sha256> <revision-reference> --assembler <assembler-reference>
```

The reviewer checks each part receipt and verifies the decompressed module against the SHA-256 in the independent review package. Subsequent assembly in that review uses the recovered module. [Assembler version and provenance](toolchain/README.md)

Add `--component` after the assembler option to compare the WASI component as well. The reviewer assembles it from the rebuilt kernel and models, then compares every byte with the component Prism delivers for the same checkpoint. The report also names the parent source, the resulting source and the published parent revision.

The browser interface accepts authenticated MCP callbacks. `reviewWorkspaceComponent` requires the exact bundle digest from a separate review, opens the private revision, rebuilds its WASI command from the kernel, UML transitions and transport model, and compares every byte with a fresh Prism component read. A dedicated module worker runs the assembler.

```js
import {openWorkspaceAssembler} from './workspace-assembler.mjs';
import {reviewWorkspaceComponent} from './workspace-component.mjs';

const assembler = await openWorkspaceAssembler(draft, assemblerReference);
const result = await reviewWorkspaceComponent(draft, compile, assembler, {
  reference: revisionReference,
  expectedSource,
  bundleSha256
});
```

For a revision that has a separately signed observation review, append its immutable evidence reference and the reviewer's independently trusted Ed25519 SPKI public PEM file.

```sh
node verifier/workspace-revision.mjs <trusted-installation-sha256> <revision-reference> <evidence-reference> <reviewer-public.pem>
```

The client requests the installed bundle through `prism_compile`, checks its SHA-256, opens the named private checkpoint through `prism_workspace_draft`, and asks Prism to rebuild from that checkpoint. It checks the checkpoint digest and source binding, assembles the expected kernel and assets independently, compares the generated receipt, and runs admission on both engines. With an evidence reference, it also retrieves the signed reports by record receipt and checks their subject and signature. The JSON output includes the exact distribution, unresolved admission findings and any signed observations.

A stored review can cover detached observations or a final distribution with both evidence documents attached. For an attached review the workspace stores the exact text of those two documents alongside the signed reports. Recovery applies them to the independently reconstructed bundle, verifies the signature for the final distribution, and repeats standards and capability validation and admission. A successful attached review identifies both the pre-attachment and final bundle. The review writer accepts `--final FILE` after the observation directory and envelope in `workspace-evidence.mjs save`.

### Hand off observations through Prism

The independent test runner can deposit its five report files in the owner's private workspace. The deposit verifies the reports against the rebuilt revision and returns an immutable observations reference and a signing request. To include final release evidence, append both the witness path and the capability transcript path at deposit time. Prism binds their exact text along with the reports. The returned `index` is a read-only `prism_workspace_draft` argument. Its private JSON artifact lists filenames, byte lengths, SHA-256 digests and per-part ledger receipts. An agent can open a single report through MCP using its path and receipts. The observation reference binds the inventory, and the reviewer rechecks every file.

```sh
node verifier/workspace-revision.mjs <trusted-installation-sha256> <revision-reference> --store-observations <observations-directory>
```

In a fresh authenticated session, the reviewer needs the two immutable references and the trusted installation digest. The following read-only command reconstructs the candidate, fetches the report bytes from Prism and independently prepares the signing request. The reviewer can compare its payload and DSSE signing bytes with the runner's request before signing.

```sh
node verifier/workspace-revision.mjs <trusted-installation-sha256> <revision-reference> --prepare --from <observations-reference>
```

Preparation returns `witnessInputs.catalogKappa` and `witnessInputs.verifications`. The reviewer derives each row from the independently observed results and the exact candidate catalog. A governed policy can require additional catalog fields and lower the maximum count. The same checks apply when attaching the two final evidence documents. The input rows retain the scope of their observations.

After signature, pass the signed envelope on standard input using `-`, or pass the path to the envelope. Supply the independently trusted reviewer public key as an SPKI PEM path or as `ed25519:<base64url-raw-public-key>`. The save verifies the signature, stores the envelope and a reference to the existing observations, and returns an immutable review reference. Opening the review rechecks the original reports and the signature.

```sh
node verifier/workspace-revision.mjs <trusted-installation-sha256> <revision-reference> --save --from <observations-reference> - <trusted-public-key>
node verifier/workspace-revision.mjs <trusted-installation-sha256> <revision-reference> <review-reference> <trusted-public-key>
```

A detached observation set can carry failed checks. The signed scope, admission findings and capability results remain visible. A release with attached evidence must pass final admission. The verifier still runs on its independent toolchain.

### Review reports from a directory

A reviewer can prepare a signing request, then save an already signed review to private Prism storage. The directory supplies the five independent observation files. For a final attachment, append the exact standards witness and capability transcript paths in that order to both commands. The existing private workspace remains the source of the release bytes.

```sh
node verifier/workspace-revision.mjs <trusted-installation-sha256> <revision-reference> --prepare <observations-directory>
node verifier/workspace-revision.mjs <trusted-installation-sha256> <revision-reference> --save <observations-directory> <signed-envelope.json> <reviewer-public.pem>
```

Successful save returns an immutable evidence reference. Preparation and recovery read private records. The command grants no release approval. A publisher-trusted reviewer binding, successful release admission, and the maintainer's signature are separate release steps.
