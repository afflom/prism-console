# Prism Console v1.52.0 candidate

**Release status is HOLD.** The parent is stable v1.51.0 at revision `daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f`. No production draft, ledger entry, signature, proposal or activation was created. The publisher is `uor://uor.foundation`. Review and signing remain with the maintainer.

**Keep the diagnostic package private.** The historical v1.51 files and earlier snapshots contain identity records. The current [isolation test](build/isolation-report.json) found no certificate records in the anonymous rebuild. All submissions in the test suite went to simulated ledgers.

## Private review evidence

The [UORC checks](tests/byte-partition.mjs) compare MCP and GraphQL output with an independently constructed frame and signing payload. The archived seed uses a 7.8 controller identity for the seal. The runtime model uses the 7.9 controller identity. The [service test](tests/services.mjs) reconstructs and verifies both encodings.

The [stage verifier](verifier/staging.mjs) reconstructs each chunk directly from candidate asset bytes and the recorded part lengths. It validates each signature and compares the exact reconstructed envelope with a digest of the intercepted ledger request. All records use a disposable key and an isolated ledger. A refused part must have no corresponding write. The [negative controls](tests/staging-integrity.mjs) exercise changes to content, ordering, chunk boundaries, identity, signatures, refusal and write counts.

Version aliases and extensions to the standards list are applied by the MCP compatibility model. Document admission descends through actual array elements and object properties. The same recursive binding is used for schema checks. The compiler derives its own function index during linking.


The [account enrollment tests](tests/enrollment.mjs) cover the signing payload, the initial onboarding count and validation failures on both engines. The new account model receives a normalized handle, public key and optional profile fields. It sets the initial role to member and reads the clock once. A caller cannot choose a role. The archived GraphQL dispatcher still parses the request and routes the result. Its remaining branches count as inherited code.

The [release review](build/release-report.json) applies to the v53 private build. The broader review replayed all 36 standards profiles in isolation and rejected 651 changed reports. A parallel browser draft preview timed out. The separate run with the same limits passed, including cold reload and restoration of the edited state machine. The separate reader session checked 32 version comparisons. The desktop project status tracks later development builds independently. The private package is for diagnostic replay only.

The [graph creation test](tests/creation.mjs) confirms that a new template can bind standards without claiming a verified implementation. Creation fills missing facets. Validation preserves the original supplied facets and refuses operations. A separate inventory test checked inconsistent entries, an incomplete edit and isolation of the original. The independent verifier exercised each of twelve missing mappings with both a true and a false completeness claim.

The [service report](build/services-report.json) includes the direct calls, invalid edits and differences from the archived implementation. The full service test is `node tests/services.mjs` and the graph creation test is `node tests/creation.mjs`.

### Independent review identity

Each new build includes a review identifier in its receipt. The compiler, browser and [independent checker](verifier/subject.mjs) derive it separately. The checker rebuilds the machine component and reads each delivered asset before matching the receipt. The browser replays the edits, compares all outputs, and compares the review identifier with the one bound into the private draft. An identifier alone confers no approval. The [edited revision test](tests/subject.mjs) changes every subject field, deletes each output in turn, substitutes a component and attempts to reuse the original review.

The [interaction test](tests/interaction-runtime.mjs) exercises the model-generated controller after an edit. The [independent records](verifier/records.mjs) include tests for the controller and edge host services. External identity providers, host adapters and durable publication still require separate evidence.

### Views, controls and type checks

The compiler builds the HTML document and stylesheet from the UI model, including nested controls, accessible labels, interaction metadata, design tokens, selector lists and the configuration used by the browser. The [independent renderer](verifier/views.mjs) reconstructs both assets from the original inputs and derives the whole edited bundle for a title, control label and color change. The [view tests](tests/views.mjs) inspect native and portable results with independent HTML and CSS parsers. The per-service tests compare private draft payloads using the same timestamp in both fixtures.

The compiler now resolves 22 elementary expression operators using named ports, checks signatures and refuses duplicate services. Interaction and label checks share a recursive model of the document. The node selected by the compiler belongs to an isolated working copy. Untrusted input cannot provide the identity of a mutable object.

## Publisher directory

The public model contains only the directory policy. The edge host reads the private `PRISM_DIRECTORY` binding for identity requests. Its value is a JSON document of type `prism.publisher.directory.v1` from `uor://uor.foundation`. The publisher must provide the binding outside all public models, bundles, assets and content-addressed storage. An operator must assign the role and revocation state of each key explicitly. See [directory input validation](src/directory.js) and the [disposable fixtures](tests/directory.mjs). No live binding has been provisioned or verified.

The exported worker was exercised using cached name and kernel resolution. A request header could not replace the private binding. Changes in role and revocation took effect on successive requests to the same worker. The fixture covered missing and malformed bindings, an unexpected publisher or issuer, duplicate and revoked keys, contributor access, and maintainer access. A conflicting subject claim resolved to the registered key owner. The signed and anonymous rebuilds were byte-identical with and without a conflicting static file. Access checks for real provider credentials, ledger persistence and publisher recovery are outstanding.

The model checks certificate issuers against the publisher policy and requires explicit active status for key and provider lookups. The exact subject lookup and the lookup that accepts the owner of an agent URI serve different purposes. A revoked certificate cannot grant access. Its subject still counts as occupied during enrollment. Google claim matching uses the declared issuer names. The name comparison folds ASCII case and rejects empty inputs or either input exceeding 512 UTF-8 bytes. The [direct probes](verifier/records.mjs) exercise those rules using a separate host. These checks do not establish that the publisher supplied the directory.

For named capability grants the edge host resolves the bearer through an internal `whoAmI` request without forwarding the grant. It requires the verified subject to match the named reader. This check is implemented in [the host adapter](src/directory.js) using the grant policy in the model. The kernel checks issuer ownership, expiry and resource access. A stream wildcard can authorize an anonymous reader with a valid grant. The regression fixture uses a shared Prism on a simulated ledger. A public stream grant does not demonstrate delivery through an external stream service.

The capability service checks the token framing, expiration, issuer, grantee and read scope before requesting signature and directory verification. The first request and subsequent reads use the same resource comparison. An exact resource or parent path can grant access. A partial final path segment cannot. The [isolated checks](tests/grants.mjs) cover 28 additional cases for named inbox and stream grants. Each tests 11 refusals and three accepted parent forms. In the [independent checker](verifier/records.mjs) a grant at its exact expiration time is refused. This verifier observes the request sent for signature verification. The isolated MCP checks perform the signature verification with disposable identities.

The handle grammar and diagnostic rules cover length, first letter, allowed characters, adjacent and trailing hyphens and the governance names. The account model distinguishes contact data from an existing verified link and a proposed link requiring provider proof. It refuses malformed identity lists. The delegation model requires a complete signed request and chooses the matching active grant before it requests signature verification. A missing delegation still follows the original non-delegated request path. The [independent observations](verifier/records.mjs) check the returned values, failure messages and pending verification state with a fixed clock.

The compiler models define how to validate unsigned integers and lists, bind a row variable, obtain bounded text, publish an asset or a JSON document and build a private draft request with linked arguments. They also specify how to select a row, continue a search, check for unknown fields or require a common witness path. The [result compiler](src/results.rs) supplies the return convention and the [independent verifier](verifier/results.mjs) reconstructs those functions. Its checks include non-ASCII input at both size limits, duplicate writes, unauthorized paths and interrupted scans.

The [staging splitter](src/chunks.js) keeps the generated Studio and Browser controls in the same part as their viewport. The [transaction test](tests/transactions.mjs) exercises 30 positions at three part sizes and checks the submitted HTML with the admission kernel. The capability declaration still fails admission while runtime generation is incomplete.

The [binary writer](src/writer.rs) derives the component byte copy, count and signed integer encodings, section header, size compaction, name encoding and command result tests from seven span rules. It checks capacity and validates the size field before moving overlapping section data. The [writer tests](tests/writer.mjs) check guard bytes and return records. The [reference checks](verifier/span-evidence.mjs) calculate expected bytes separately, including the signed 64-bit limits. All writer cases run on the native and portable engines.

The [candidate checks](tests/closure.mjs) use an isolated ledger, an ephemeral signing key and an active test certificate. The kernel resolves the exact requested entry and asks the host to verify the signature before it accepts the staged inventory. The inventory must have distinct artifact identities, valid tags and consistent caller fields. A kernel bundle requires a head and a capabilities record. The [independent checks](verifier/records.mjs) construct a separate signed statement and check the verification request against the public key. These checks establish the candidate signer and inventory in the fixture. Promotion still requires checking the actual staged bytes and their ledger receipts. No live ledger or deployment was used.

### MCP consent and grant redemption

The workspace models now describe the public client check, consent fields and decisions, PKCE verifier grammar, signature request and grant lifetimes. The [host adapter](src/consent.js) obtains the selected key from browser custody and renders client fields as text. The consent decision excludes the private draft key. Protected draft operations still need a separately supplied encryption key. The public client uses the advertised authentication method `none`. See [RFC 7636](https://www.rfc-editor.org/rfc/rfc7636.html#section-4.1) and [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14).

The publisher must supply transactional storage through `PRISM_OPENID` on every worker for this issuer. Code redemption and refresh compare and replace credential digests in a transaction. An access credential has a maximum lifetime of one day. A rotated credential cannot outlive the original 30-day grant. Missing storage prevents issuance. The [rotation checks](tests/oauth.mjs) use a disposable SQLite database, simultaneous refresh requests and a restart across engines. The [browser journey](tests/persistence.mjs) cancels, approves, redeems, rotates and verifies the resulting account. The independent [record checks](verifier/records.mjs) compare the generated rules against fixed times, callback addresses and a separate signing key. These observations cover isolated sessions. The publisher binding and real client interoperability still require verification.

The [client metadata](https://chatgpt.com/oauth/W62aSDE-VDno/client.json) explicitly allows `none` as well as its preferred method. The public authorization flow requires a supported method. It rejects requests that submit client secrets or assertions. The [independent grant probes](verifier/grants.mjs) exercise 25 cases per client and engine with the [captured public document](tests/chatgpt-client.json) and Prism's own document. They measure access after one hour, after one day and after 30 days. The checks use disposable keys and an isolated clock. No credential goes to an external client.

The [standards replay](verifier/standards.mjs) now compiles the candidate in two separate workers. The native worker requires a compiled module and the portable worker receives only a parsed program. Each rebuilds both the kernel bundle and the component through MCP. The verifier compares the complete results for every profile and each grant observation. Browser and provider fixtures remain separate inputs. Matching results cannot substitute for missing publisher evidence.

## Which runtime ran

The connected Prism Testnet returned Kernel 7.8.0 and spec 1.51.0. It caught its 44 planted defects, accepted the empty concern from the audit, and accepted a read-only check of a proposed concern describing this work. The live `prism_run_app` sandbox executed the Testnet Prism's `summon` transition from Idle to Active. The connected admission tool accepts graph operations. It did not boot the replacement edge bundle. Results are in [live-testnet.json](build/live-testnet.json).

The [connected sandbox capture](build/live-transition.json) contains the candidate Testnet Prism and a copy with one changed transition. Each model was sent separately to `prism_compile` and `prism_run_app`. From Idle the original `summon` reached Active and the changed version reached OfflineReady. The [offline replay](tests/live-transition.mjs) checks the model digests, the returned 445-byte modules, the emission tags and all 18 state and event combinations. These observations cover the public 7.8.0 sandbox running individual models. They carry no publisher signature.

The isolated candidate runs an extended 7.9.0 kernel with the Prism host ABI. The same bundle reproduces itself on native WebAssembly and the portable interpreter. Its compiler requests two resident documents through the host. They are the workspace model and the digest-pinned runtime library. No account credentials, archive, local HTTP server, Rust, Node, or external source retrieval participate in that in-kernel compilation. The test harness supplies a host and isolates network access.

## What the models generate

The editable document is [models/workspace.json](models/workspace.json). It defines the console document, styles, tokens, control bindings, event targets, navigation, editor actions, service worker configuration, manifests, built-in state machines, transport size, graph, and platform documents. The kernel derives manifests and checksums, emits HTML, CSS, browser scripts and WASM, then packages all 42 assets. Browser navigation and workspace actions are selected by model properties. The running kernel executes the generated transition function.

**Self-generation from high-level models remains incomplete.** The compiler derives 515 of 627 defined WASM functions entirely from model definitions. They cover 414 runtime projections, a 1,000-entry vocabulary, control-plane synthesis, six lexical relations, 79 byte and failure rules, UML transitions, transport sizing, five SIMD predicates and seven identity lookups or seals. Of the other 112 functions, 31 retain some or all of the imported application logic and 81 implement the compiler and its support routines. The resource resolver is generated in full. The optional seed migration uses the digest-checked executable and a Rust extension. The truncated Rust file remains untouched.

The [origin report](build/origins-report.json) traces direct calls in the sealed kernel by function slot. Of the 112 functions with inherited instructions, 111 can be reached from an export. Of the 515 generated bodies, 499 have no transitive dependency on inherited kernel functions. The 31 host imports are reported separately. Reachability alone cannot establish which branches executed.

### Compiler and machine checks

The declaration for each of the 79 span rules defines its diagnostic, fixed fields and parameters. The model also defines numeric limits, permitted character classes and an ASCII lookup. The [independent compiler](verifier/services.mjs) orders keys lexically, including keys that look like integers. The [span tests](tests/spans.mjs) check 86 rejected changes. The executable still contains inherited routines for lowering the validated rules.

The UML executor selects the machine, state and event, then obtains the next state from the generated WebAssembly transition function. A second model derives expected results directly from the graph and compares them with the running function. The [independent tests](verifier/records.mjs) check all 81 combinations across nine machines, including missing edges. A changed target in a separate graph must produce exactly one mismatch.

The [draft recovery fixture](tests/edit.mjs) verifies that an edit to the shared HTTP response takes effect at the discovery endpoint after restoration. A development build copied the response and lost the edited header. The discovery model now calls the shared response service and adjusts the media type for the key set. The fixture also reopens a private checkpoint after 66 newer records.

### Remaining runtime dependencies

The [dependency report](build/origins-report.json) follows the [uor-x coverage approach](https://github.com/afflom/uor-x/blob/91f5763624b38ca8db71620891bbc5bd89f20826/facets/README.md). Its [analyzer](verifier/frontier.mjs) groups cycles even when the path crosses generated functions. For each group it reports the generated callers, the smaller set that the group alone would unblock, remaining prerequisites, direct host calls and affected exports. Tests cover a cycle, a shared prerequisite, a caller with two dependencies and an invalid edge. The verifier reconstructs this information from each sealed binary.

Fourteen of sixteen exports currently have no path to an inherited function. The two remaining entry points are important. `edge_init` reaches 34 such bodies and `edge_step` reaches 109, with overlap. The three mutually dependent dispatch functions with inherited code occupy 27,077 instructions. The compiler's span generator alone occupies 14,773. The totals include every instruction in a mixed body. Neither instruction counts nor export counts establish the fraction of work done. The [uor-x Rust intake](https://github.com/afflom/uor-x/blob/91f5763624b38ca8db71620891bbc5bd89f20826/rust/intake/src/bin/uorx-lower.rs) can report what compiler input it translated. The truncated source cannot supply that input for the complete kernel. The candidate has no dependency on a local uor-x checkout.

The compiler and the application now use the same three digest projections for compression, bytes and lowercase hexadecimal. The model selects the fixed [FIPS 180-4](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.180-4.pdf) algorithm. The [checks](verifier/span-evidence.mjs) compare 54 outputs per engine and the archive with Node's cryptography library, including unaligned writes, padding boundaries and partial blocks. The old private copies in the compiler are absent. Both draft entry and workspace flow now have fully model-derived kernel dependencies. Encryption and ledger access remain separate operations.

The browser admission probe distinguishes malformed JSON token requests, a missing grant type and an unsupported grant according to [RFC 6749 section 5.2](https://www.rfc-editor.org/rfc/rfc6749.html#section-5.2). The SCM probe records new confirmation writes before the refreshed queue can replace them. The independent checks still require the actual signed operations and readback.

The resource model resolves public contract identifiers, existing records, registry references, operator aliases, profiles, storage, inboxes and subscriptions. A denial retains a distinct result from a missing item. [Resource comparisons](tests/resolution-cases.mjs) cover 59 historical inputs. [Independent checks](verifier/records.mjs) cover the nine public contracts, missing and private records, addressed and broadcast messages, ADR aliases and selection of the principal for a fresh context receipt. The compiler validates that every source of identity occurs once.

### Authorization, response routing and admission

The model binds a state change to a named destination. The reviewed interface defines the signature, state fields, and continuation numbers. The compiler checks the canonical model before allowing either change. The [authorization tests](tests/authorization-cases.mjs) compare 24 combinations of request routing, identity, draft keys, scope and saved query with the archived kernel. A request for a different owner's resources fails before the edge sets the verified flag.

The response model handles ten states. They cover cached requests, resumption of MCP, client metadata for authorization and token exchange, two resource reads, compiled artifact refresh, standards discovery, OAuth discovery and proof consumption. An unrecognized state falls through to the remaining kernel logic. An explicitly empty response completes the selected handler. The [resource checks](tests/resume-cases.mjs) and [discovery checks](tests/discovery-phases.mjs) exercise both engines. The proof and candidate handles are cleared before the response leaves the kernel.

The admission evaluator now projects rule expressions from the workspace model. It limits recursion to 24 and graph expansion to 64 passes over the declared nodes. A long forward chain can be processed in one pass. The [104 examples](tests/admission-rules.mjs) include reverse-ordered chains, custom field names, duplicates, digest and standard checks, and the paired vectors in ranks 38 through 42. The verifier also evaluates separate examples against the reconstructed module. The evaluator, admission gate and Testnet vector pairing no longer reach an inherited function. Other stages of admission and Testnet still do.

The compiler reports `runtimeCoverage` for the resident library before code generation. The browser includes these counts in the compiler report and its clipboard copy. Only the capabilities document declares runtime completion in the source. Prism projects that value into the emitted rule table before computing its digest. The [runtime checks](build/runtime-claims-report.json) run on both engines and reject seven duplicate, invalid or unsupported declarations per engine. Imported functions still include compiler support for status checks and component generation.

All 86 inherited static event-handler bodies have been removed from the imported binding table. The model defines 157 listeners using 67 reusable flows and 28 effect types. The service worker comes from the public shell and cache policy. Another 33 dynamic registration sites now use model definitions. The controller still supplies service implementations, effect dispatch and browser support code. The edge host is still a runtime dependency. Discovery, workspace revision, and the admission-controller identity now derive from the model together with the emitted artifacts. The agent context now takes all 49 journey identifiers from the MCP manifest. Its public form uses an anonymous principal. The resolver inserts the authenticated principal into the response before computing the digest. The historical namespace publication record has not been reissued.

[Runtime services](src/services.rs) compile input and output relations into functions. Examples include HTTP headers, protocol metadata, role decisions, validation and ledger records. The kernel checks the declared arguments, available context, dependencies and operation types before generation. The model also includes a synthetic voice recording and transcript for the catalog briefing. The compiler emits the recording as a binary MP3, binds the HTTPS reference to its bytes and includes the digest in the catalog and receipt. Reproduction needs no speech software.

The model defines the subjects of two verification requests. The [compiler](src/subjects.rs) looks up model types in the workspace, console outputs in the producer graph and the shared witness path in the standards catalog and handoff. The standards consumer requires 17 ordered subjects. Replay requires six local subjects and a named public client. The runtime library binds that client to one metadata GET. A projection cannot add request headers or choose a different URL through this operation. The [independent assembler](verifier/subjects.mjs) reconstructs the selectors for each consumer position and checks them against the model.

The [two-engine test](build/subjects-report.json) inspected both effect descriptions without sending requests. It exercised eleven generated functions in the original and edited bundles. Only the edited account section policy returned `teams` when enabled. The [evidence check](verifier/subject-evidence.mjs) reproduces the edit and its compiled kernel. The test rejected twelve invalid plans and three invalid bindings for GraphQL field names. Both GraphQL functions still call inherited argument parsers. The public key response comes from the OAuth model. These checks do not establish a provider session, authorize a release or attest standards conformance.

The model now computes byte offsets for `digest`, `chunk_plan` and `chunk`. Its binary partition operation requires the generated host adapter, which preserves byte slices even when a boundary divides a UTF-8 character. The compiler refuses to return a partial result if a slice is a string or the input exceeds 8 MiB. An empty input has a single zero-byte block. The [partition test](tests/byte-partition.mjs) compares byte counts, digests and tags on both engines. The [MCP trace](build/routes-report.json) compares the compiled blocks to encoded stage data.

The `flow.verdict` projection receives the existing payload, graph and model validation findings. It refuses absent inputs, malformed types and runs without a valid checkpoint seal. This change removed the old conditional seal check. The [bootstrap linker](bootstrap/inputs.mjs) still uses the inherited dispatcher to reach these projections. The dispatcher continues to count as inherited.

### Reading artifact bytes

Call `prism_inspect_artifact` with a public path, an optional byte offset and an optional byte limit. Both numbers are nonnegative integers up to 2,147,483,647. The default offset is zero and the default limit includes the remaining file. An offset equal to the file length or a limit of zero returns an empty range. An offset beyond the file length is refused.

```json
{"path":"/media/layers.mp3","offset":0,"limit":8}
```

Read `contentBase64` for exact bytes and advance by `returnedBytes`. The `blake3` and `totalBytes` fields describe the entire file. The optional `content` field appears only if UTF-8 decoding and re-encoding preserve every byte. The request model excludes the private proposals directory and the return path requires an original binary payload. This fixes the former character offsets and lossy text conversion. Agents that counted characters should use the byte offsets.

The [range report](build/artifacts-report.json) covers full reconstruction of the console document and MP3 on each engine, including unaligned UTF-8 reads, zero length, end of file and a limit that would overflow a signed sum. The [reviewer](verifier/artifacts.mjs) compares each slice and both file digests to the sealed originals. Both dispatchers still contain inherited logic outside the generated request and completion.

### Language and byte rules

The [language compiler](src/languages.rs) lowers character classes, state transitions and acceptance rules from the model into executable validators for hex, digest, URI and version fields. Prism limits version labels to 63 bytes. The [language observations](build/languages-report.json) include [Semantic Versioning](https://semver.org/spec/v2.0.0.html) examples and UOR identifiers. Both runtimes agreed on 40 cases and rejected 15 invalid definitions and layout edits. A private edit reduced the version limit to 12 bytes. The [independent verifier](verifier/language-evidence.mjs) rebuilt the changed kernel and checked its digest and the recorded results.

The [byte rules](src/spans.rs) compile component names, character sets, case folding, prefix and suffix checks, cursor movement, byte searches, copies and string lists. The model defines the allowed character groups, operator suffix and case-folding capacity. Existing byte callers retain their argument order. The generated failure path traps immediately. The historical failure path could spin indefinitely.

The [comparison](build/spans-report.json) covers 256 byte values, 14 strings and 325 searches on each engine. The archived membership helper expects a nonempty input and its caller checks that precondition. Five empty membership tests apply only to the new engines. The [independent check](verifier/span-evidence.mjs) computes the expected results directly. The native and portable engines also trapped on eleven fault paths each. Seventy-six invalid definitions were refused.
 
Eleven more modeled functions read byte ranges and UTF-8 text. The tests compare 41 reader cases per engine across the archive and both candidate engines. A separate scalar implementation checks the expected values. Eight additional invalid definitions and nine additional altered reports were rejected.
 
Eight additional rules cover ordinal normalization and ordering, ASCII comparisons, variable-length integer coding and binary sections. Each engine ran 223 additional cases. The frame reader reports truncation and overflow separately. The slice reader preserves the archived six-byte consumption limit. This low-level reader alone does not validate a complete WebAssembly module.

The path rules check 116 resource and operator cases per engine. The compiler rejects overlong path input by reading an extra byte before validating the path. The [reader observations](build/spans-report.json) also cover 75 numeric, dotted octet, ASCII search, replacement and suffix cases per engine. Six extra boundary checks run only in the candidate. They include an empty search string, for which replacement preserves the input, and a resource path longer than 512 bytes.

The compiler derives 14 of its own formatting and record helpers from the service model. They print instructions, allocate temporary variables, prepare vector locals, extract outputs and asset bodies, set fields and stamp canonical documents. The bootstrap checks the ABI, literal bytes, host calls and internal references of each replaced definition. The kernel and independent verifier check each compiler rule against reviewed layouts. Five printers permit LF or CRLF. A private [editor test](tests/compiler.mjs) changed the service printer, inspected the observable output on both engines, reproduced the entire child from a cold start on each engine and verified that the parent remained unchanged. The edit tests also reject four unreviewed replacements. This covers only the named helpers. Larger components of the compiler still come from the resident library.

The compiler also uses three model predicates for membership, field safety and allowed UI routes. Its seven fatal error handlers share the existing abort policy. Three range rules derive the ASCII test, first byte difference and balanced join. The [span probes](tests/spans.mjs) compare 617 range and writer results per engine, including empty slices, multibyte text and out-of-bounds refusals. These checks include direct calls to private helpers even if an earlier failure already stops a normal request.

The draft writer derives its visibility decision, cache update and ledger request from projections. Its anchor projection defines the in-toto statement, DSSE framing, envelope, key encoding and payload limit. The [Web Crypto adapter](src/anchor.js) signs a content statement using a public, deterministic per-document input. The model generates the request and the ledger envelope. The bootstrap removes the twelve private signing routines after checking every caller. Eleven existing projections now occupy retired slots and the new entry projection completes the HTTP request. It supplies no evidence of the owner's identity or release approval. Draft encryption and decryption still depend on the inherited sealing functions. The [comparison](tests/services.mjs) checks 12 anchor inputs, 12 entry inputs and 17 write requests. The writer refuses a private or unclassified body without its sealing key. In the old writer that condition could produce a plaintext batch when called directly. The public marker exception only covers a deletion with the exact five tombstone fields, matching owner and a draft identifier. The [independent checker](verifier/records.mjs) verifies the signatures on correctly framed bytes, rejects the unframed payload, checks size refusal and observes the suspended write registers.

The GraphQL field reader covers the supported subset of queries with nested selections, aliases, inline fragments, arguments and comments. The response path returns a parse error when the reader rejects a selection, including an empty child, an unsupported directive or a second selection after the first. This path still depends on an inherited router. The release list model filters status and state, finds the requested candidate or release and applies the numeric limit. It uses token boundaries to distinguish a literal limit from a mention in a comment, quoted string or longer name. The comparison covered 98 pages, and an independent projection check covers another 16. The reader checks include 11 calls per engine to execute_graphql with an isolated ledger.

The account and kernel statement models share the in-toto signing input. The controller identity is derived from the current kernel version. Account statements apply the onboarding rules used during enrollment. An authorization request with extra segments, a trailing space or a different scheme is rejected before verification. For a verified association, the link model pairs each provider assertion with the matching issuer and subject. Its proof queue and the authorization lookup use distinct continuations. These diagnostics inspect the generated requests and the states awaiting replies. They use test values and never contact a provider.

The handle reader folds ASCII letters and recognizes a scheme, an optional @ sign and a path separator. It rejects input longer than 64 bytes. The old reader silently dropped excess bytes and could resolve a different owner. A second rule encodes digest bytes as unpadded base64url after the modeled digest checks. Each engine exercised 25 handle and digest inputs.

The portable instruction profile specifies extensions and limits for integer instructions, single-result blocks, local counts and nesting. The [scanner](src/binary.rs) checks section order and bounds, function counts and bodies, control labels and immediates. The independent verifier checks complete module typing and structure separately. The profile deliberately excludes instructions such as sign extension. Its checks do not establish general WebAssembly conformance. The [corpus](tests/binary.mjs) covers 22 accepted modules including the old and new kernels, 14 valid modules outside the profile, 62 malformed binaries and six observations after changing the model. Both execution engines must agree on all 104 cases.

PNG and ZIP use one checksum rule. The decoder for form and query parameters turns a plus into a space, decodes an escape once, preserves malformed escapes and uses the last repeated value. If the body or a decoded component is too long it discards the entire record. The byte checks cover 61 conversions and checksums. The independent reviewer reconstructs these results for the native and portable runtimes. The source marker and tag readers use the same digest vocabulary as the model checker.

The renderer selects media, evaluates the model and constructs its content, digest, receipt and response. Graphical and descriptive content have separate editable definitions. Application JavaScript exports a static record. The worker route uses the same network-only prefixes as the workspace, plus the media path. The [renderer tests](tests/render.mjs) cover 220 archived responses, parse the JavaScript without evaluating it, and check the worker separately on both engines.

The BagIt writer emits the full SVG used in the direct response. Each member is limited to 98,304 bytes. Larger inputs cause an explicit refusal. Its predecessor silently cut the image at 4,096 bytes. The independent record checks examine the central directory, local records, checksums, and exact bytes of a multilingual image.

The media model defines RGB channel values, the PCM sample rule, MIDI notes, the model digest and escaping for text and attributes. The original encoder cut off long UTF-8 input. The updated escape rule handles complete inputs through 131,072 bytes and returns a visible placeholder for longer text. The [format checks](tests/formats.mjs) compare binary output against the archive. A child model changes width, red intensity, sample rate and note velocity. Both engines return matching files and BagIt payloads in 20 MCP responses. The independent verifier decompresses the raster, verifies PNG checksums, and calculates samples and notes from separate reference formulas.

The application model defines the export list, constant inputs, state and event indexes, transition rows, data segments and expression operations. The compiler and interpreter share that operation table. The model checker rejects malformed expressions, unsupported operations, invalid i32 constants and excessive nesting. This update replaces five application bodies. The lowering of these definitions adds six functions to the compiler, which are included in the outstanding count.

The [application tests](tests/guest.mjs) compare the nine built-in modules to the archive. They execute guest WebAssembly directly and compare the results with 96 MCP evaluations per engine. Both engines reject 16 malformed programs. A child built through MCP accepts an added operator alias with expression trees and postfix lists. The original unsigned remainder guard left a redundant stack value. The updated emitter consumes the divisor before testing it. For models without a program, the evaluator follows the state transition at the supplied x and y values. The independent [reconstruction](verifier/guest.mjs) and [record checks](verifier/records.mjs) verify both the generated kernel instructions and guest behavior.

The request model chooses local replies, public discovery, event streams, snapshots and the MCP workspace. Entry clears the preceding dispatch's identity, session, request, paging and release values. The internal graph admission request removes authorization before review. The [service tests](tests/services.mjs) compare 107 requests and their resulting state against the archive. The independent verifier checks that the previous request's values do not survive. The policy vocabulary is retained.

Two admission projections find the first forbidden key or executable value in a nested field and apply matching artifact rule expressions. The former fails closed when a string exceeds 262,144 UTF-8 bytes. A missing or overlong violation code produces a named rejection. The executable text reader, rule evaluator and continuation handlers still contain inherited code.

The ledger models reconstruct the signed statement, public key and DSSE verification bytes. They apply the same certificate policy to individual entries and batches. The archived reader differed on ten observations involving the publisher's issuer. The new reader checks the issuer, subject, role and revocation flag. Recovering a candidate certificate does not verify a signature. The account reader selects the last entry at the greatest matching ledger index and supports an attestation or a nested payload. The artifact and release models record the requested continuation and the state required to resume. Tests compare the emitted requests, saved values and continuation numbers.

Case D-52 requires one completed step with an incomplete agent and two with a complete one. Both records must stay short of WorkspaceReady when the profile and linked identity are absent. Onboarding has separate counts for verified and completed steps. A skip affects only the completed count. A linked identity requires a verified flag, issuer and subject. An active agent requires an alias, a public key and an explicit false revocation flag. The agent list checks duplicate aliases and duplicate keys. The [independent verifier](verifier/records.mjs) checks malformed records, skips, an enrolled account with one step, and a profile with four verified steps. Provider proof and delegated access still require the separate identity journeys.

The release review model selects a proposed approval or promotion, checks the selected key and admission result and records continuation state. The acknowledgement projection interprets the returned receipt according to the pending operation. The [review fixtures](tests/review-cases.mjs) compare 52 paths against the archived kernel, including four requests admitted against the candidate snapshot. All keys and receipts in these comparisons are disposable fixtures.

The release model marks a ready proposal as superseded only when another ready proposal for the same version has a strictly higher unsigned ledger index and a candidate identifier. For equal highest indices, the first matching candidate supplies the replacement identifier. The compiler confines edits to the two status fields. A separate namespace rule can write only the namespace, layer and visibility. The kernel rejects attempts to add a role to either write set.

Other models project enrolled and publisher sessions from the supplied identity context, compose the lookup and publication requests, construct the in-toto entry and attach the receipt to a rendered surface. The renderer and the digest primitive still use inherited routines. The text digest returns no value for an input over 98,304 UTF-8 bytes. The previous helper silently hashed the first 98,304 bytes. Independent checks use the Node public key encoder and SHA-256 implementation to verify the entry. These diagnostics do not send ledger requests or confer authentication.

The query and admission models share a token matcher. One rule searches complete words in a request. Another requires a leading keyword, a separator and a nonempty claim. The controlled-language rule checks a minimum length, a prohibited abbreviation and a word list that can be supplied by the admission controller. The current session, artifact reference lookup and minor version change also use projections. The [service tests](build/services-report.json) compare 403 new examples with the archive.

The statement model prepares the two in-toto subjects, predicate identifier, predicate and DSSE pre-authentication bytes for review. The seed linker verifies that the old wide multiplication helper is unreferenced before reusing its slot for the new envelope projection. The tests compare 48 preparation and type cases with the original and independently compute the bytes for 24 new envelopes. Preparing a statement does not create a signature.

Two recursive model projections inspect nested JSON values. One finds prohibited regex keys and source markers. The other selects requested GraphQL fields, preserving arrays and excluding reserved names. The compiler only permits recursion to the child currently being visited. A third projection applies the first matching URI migration separately to a graph row and its payload. The diagnostic comparisons include nested arrays, partial selections and repeated source URIs.

The [independent record checks](verifier/records.mjs) use a separate in-memory implementation of the handle interface. They add diagnostic exports to a second assembly after the first assembly matches the sealed bytes. The 2,467 checks cover inventory lookup, model input selection, certificate ownership, revocation and name conflicts, resource scope and alias priority, pattern membership, artifact classification, approval and promotion records, signature request formatting, field defaults, equality, UTF-8 length, public key length, OAuth client hints, reconciliation, delegation, artifact selection and flow checkpoints. Sixty-three substitutions with matching function signatures were rejected. Extracted OAuth fields are hints only. Authentication still requires verified evidence.

The service tests also check the removal of a hardcoded steward fallback and two numeric corrections. Values that differ by 4,294,967,296 must remain distinct in equality checks. A nonzero multiple of that value must still be treated as nonzero. Draft write receipts retain the original ledger index. The tests compare both private revision receipts with their pinned reads above the 32-bit range.

### Inventory and incomplete records

The editable snapshot now contains one `prismSummaries` list. The compiler derives the published `prisms` table and the `inventory.populate` lookup from that list. It checks the Prism names against the vector manifest and standards catalog, requires matching URIs, operators and versions, and refuses contradictory facet masks and status flags. A populated or absent lookup is left alone. An empty lookup receives the sealed index. These records describe the declared inventory. They do not prove journey execution or release readiness.

The [inventory probe](build/inventory-report.json) removed the first entry's completion claims and cleared its mask. Both engines preserved the change and rejected replacement of existing data. The compiler refused 15 inconsistent inputs. It derives the agent context count and aggregate status from the same inventory. The complete parent and incomplete child each returned identical context documents through the published asset, MCP resource resolution and control plane synthesis. The [verifier](verifier/inventory.mjs) recreated the edited source and rebuilt the kernel, including its embedded lookup. The separate `workspace.prismInput` service keeps an explicit model intact. Name and URI defaults for a new input confer no validation status.

### Editing a validation policy

The [contract compiler](src/contracts.rs) accepts ordered rules in `runtime.services`. An audit receives a document and a list of failures. It can require a condition, guard a block of rules or evaluate a rule for each row. Each rejected requirement contributes a code, message and Prism. Collections support `$some`, `$every`, `$count`, `$find` and `$filter`. The UML reachability check uses `$grow` to collect newly reachable states until no further additions occur. Its limit is 128 states and 128 passes. Row names and indices have local scope. The schema validator descends only to an actual property or array element. An ordinary projection cannot call itself.

For example, append this rule to the existing `facets.concerns` output array in a private edit. Supply the complete revised array as the value of `setProjection`.

```json
{
  "require": {"$atLeast": [{"$length": {"$input": "document"}}, 2]},
  "failure": {
    "code": "REVIEW_TWO_CONCERNS",
    "prism": "concerns",
    "message": "At least two concerns are required."
  }
}
```

The [service tests](tests/services.mjs) checked that the fork rejects one concern and accepts two while the parent still accepts one. The independent verifier computes the source digest of the same edit. The service selector in the browser, MCP schema and build graph all derive from the same registry.

The kernel derives the required standards count from the 36 catalog rows. It checks the validator name, version, kind and integrity against that registry. The kernel validator's witness binds its digest to the reported kernel. The independent assembler separately compares the candidate against the release pins. A well-formed record alone establishes no conformance. All successful witness examples in [the policy fixtures](tests/contracts.mjs) are synthetic and excluded from the candidate.

### Testnet cases and verdicts

The 52 fixed cases live in `runtime.services["testnet.inventory"].output.$cases`. The model names the observations to collect from admission, protocol, interpreter, signing and account services. The [observer adapter](src/observations.rs) limits each projection to the read-only calls in its ABI. A case defines its own expected outcome. For example, a rejection for missing fields no longer counts as detecting imperative content. A head with a valid seal must pass before the modified seal can demonstrate rejection. The portable opcode case first supplies a structurally valid binary with a supported instruction and changes one instruction for the negative control. Both raw and staged binaries are tested.

Prism derives the operation digest, rule-vector comparisons, inventory, summary and CloudEvent from projections. Every inventory item is bound to the canonical case definition. The browser receives the digest of the ordered definitions and the current rule-table digest in the generated configuration. It checks those against the Testnet response before a signing request. Studio refused a changed definition even with unchanged counts and a recomputed inventory digest.

The [challenge report](build/battery-report.json) contains two private checkpoint replays. Changing the first sample to ordinary prose produced 51 of 52 detections. Changing one input or expectation in every case produced zero. The independent [battery verifier](verifier/battery.mjs) applies the scalar edits, checks the model and checkpoint hashes, assembles both changed kernels with wasm-tools and reconciles the complete native and portable reports. The original kernel retained 52 of 52 detections. These tests do not execute the browser and machine journey inventories. The model now defines the shared admission evaluator, namespace selection, UML state closure, OPM links and control bindings. The payload scanner, expression interpreter, cryptographic operations and staging receipt checker still use imported code.

The [admission report for altered witnesses](build/gates-report.json) records 12 changes checked through GraphQL evaluation, Testnet, preparation and signed submission. All 48 calls refused the changes without a ledger write. The original request wrote once to the simulation. The admission rules match Testnet telemetry against the operation digest, current rule table, kernel, spec and replayed case inventory. A separate verifier checks these results against the pinned inputs.

The control-plane projection now takes its seven documents from `runtime.controlPlane` and the current model inputs. Previously four outputs differed from the served files. `prism_compile` with action `synthesize_control_plane` produces the running revision. To change a version or artifact, rebuild from the revised model. Mixed revisions and direct artifact overrides return `REBUILD_WORKSPACE_REQUIRED`. The binary still contains inherited tool dispatch and ledger logic.

## Agent and browser use

On the candidate, call `prism_compile` with the following arguments.

```json
{"action":"rebuild_workspace","context":{"view":"graph"}}
```

Use the returned `sourceBlake3` as `expectedSource`. An edit can contain several ordered operations.

```json
{
  "action": "rebuild_workspace",
  "context": {
    "view": "edit",
    "expectedSource": "<sourceBlake3>",
    "edits": [
      {"op":"setControlLabel","control":"comp-run-btn","value":"Rebuild and inspect"},
      {"op":"setTransition","prism":"prism-compiler","from":"Idle","event":"summon","value":"OfflineReady"}
    ]
  }
}
```

The other operations are `setTitle`, `setRoute`, `setPartBytes`, `setClientName`, `setFlowPolicy` and `setProjection`. Read `view: "model"` and choose a service from `runtime.services`. Use its name as `service` and supply its complete revised `output` object as `value` to `setProjection`. For example, the edit test copies `http.json`, adds a single response header, saves a private checkpoint, restores it in a fresh host and verifies the header over HTTP after booting the rebuilt kernel. Edits are previewed without a write. An authenticated client can use the returned `save` and `restore` tool plans with `prism_workspace_draft` and a private draft key in its authenticated transport. The browser derives that key from the unlocked account. Never include it in the model or checkpoint. An agent whose client cannot pass the key needs a client with private draft transport. No public fallback is used. These calls persist to a ledger when connected to a real publisher.

For a single value inside a projection, supply its `path` relative to `output`. Object keys are strings. Array positions are zero-based integers. The following operation changes the label in the first Testnet case.

```json
{
  "op": "setProjection",
  "service": "testnet.inventory",
  "path": ["$cases", 0, "label"],
  "value": "Rank 1 imperative content"
}
```

Each path must resolve to an existing scalar of the same type. Full output replacement remains available without a path. A path lets the 28,016-byte Testnet case array stay in Prism during editing. The browser test recovered a title, a fallback value and a Testnet label in one private revision after reload. The 52-edit test used a 7,736-byte checkpoint.

Keep the full private reference in the form `edit-<digest>@<recordUuid>`. The pinned lookup uses the original authenticated ledger index and owner key, including after the latest 64 entries have changed. Old references without a record ID still search recent entries.

### Private agent revisions

The browser and agents can both save a revision through `prism_workspace_draft` on the candidate. The following calls use the same source pin. Copy the returned reference in full. The browser uses the unlocked account's private draft key. Agent requests that access storage need a bearer and the matching 32-byte draft key encoded in base64url in `x-uor-draft-key`. Keep credentials out of the model.

| Action | Arguments in addition to `expectedSource` | Result |
| --- | --- | --- |
| `preview_revision` | `edits` and an optional prior `reference` | Replayed checkpoint and digest without a write |
| `save_revision` | The preview inputs and preferably the preview's `checkpointBlake3` as `expectedCheckpoint` | One encrypted write followed by pinned readback. A confirmed receipt includes `reference` and the full ledger index |
| `open_revision` | `reference` | A recompiled checkpoint after owner, content and revision checks |
| `build_revision` | `reference` and a `view` of `receipt`, `artifact` or `handoff` | Build metadata, an artifact part with `path` and `index`, or a private SCM plan with `summary`, `operations` and optional `index` |
| `build_revision` with `view` set to `run` | `reference`, `prism`, `state` and `event` | Cold execution with the source, checkpoint, bundle and kernel digests and the observed transition |
| `build_revision` with `view` set to `flow` | `reference` and a `flow` object | Run the edited credit policy in a fresh instance. The receipt includes the complete flow state and revision digest. |

To run the saved example, pass `prism-compiler`, `Idle` and `summon` respectively. The [workspace host](src/boot-machine.js) takes the executable only from the internal compiler response. It checks the bundle, kernel and source digests and compares the emitted UML against the editable model. The [shared transition runtime](src/transition-runtime.js) invokes the generated export in a fresh instance without access to host services. The compiler keeps the bundle in Prism. The caller receives a receipt with `releaseReady` set to false. This action never activates the edited build.

The [agent test](build/runner-report.json) submitted all four edits together under a separate disposable identity. The [independent check](verifier/runner.mjs) compares that receipt with the browser's four consecutive revisions and requires the same content digests and transition. The two separate ledger record IDs must differ. [Fault injection](tests/runner-integrity.mjs) checks 12 altered compiler inputs, a wrong transition and a forbidden host call.

A pending response preserves the record reference. Try reopening that exact reference before making a second write. A conflict requires a new preview. The [host](src/workflow.js) bounds nested calls to six steps and allows one private edit write. The compiler receives no bearer or draft key. PATCH reconciliation requires the existing role check and a positive verdict from the shared graph evaluator on the same kernel and parent. Tests rejected an incomplete concern and a personal storage operation in a system patch.

### Editing and running a private flow

Choose **Flow policy** in [the private editor](build/flow-editor.png). The compiler returns the current policy with `view` set to `model`. The browser and the two MCP edit interfaces use the same model fields. The compiler derives the edit schema once from the service inventory. An [MCP client](build/discovery-report.json) checks both schemas through `tools/list` and compares their preview checkpoints.

The following example reduces the number of initially eligible tasks from four to two. Send it to `prism_workspace_draft` with the source digest returned by `prism_compile`.

```json
{
  "action": "preview_revision",
  "expectedSource": "<sourceBlake3>",
  "edits": [{"op": "setFlowPolicy", "field": "initialCredits", "value": 2}]
}
```

The compiler checks all six settings together. Credits must satisfy `1 ≤ minCredits ≤ initialCredits ≤ maxCredits ≤ 128`. The circuit breaker failure threshold ranges from 1 to 128. The default delay is a positive integer in seconds. It must fit within the retry budget, which ranges from 1,000 to 86,400,000 milliseconds. Save using `save_revision` with the same source pin and edits plus the preview digest as `expectedCheckpoint`. Use the saved reference in this request.

```json
{
  "action": "build_revision",
  "expectedSource": "<sourceBlake3>",
  "reference": "<saved reference>",
  "view": "flow",
  "flow": {
    "action": "create",
    "flowId": "private-probe",
    "steps": [{"id": "a"}, {"id": "b"}, {"id": "c"}]
  }
}
```

Keep the returned `flow` object. To resume, replace the request's nested object with `action` set to `advance`, the same `flowId`, the full object as `flowState` and `event` set to `{"type":"dispatch_ready"}`. The first two tasks become eligible for execution. Use `get` with the same state and no event to check a checkpoint. The runtime stores the edited policy in the private revision. The caller retains the execution checkpoints. The checkpoint digest checks consistency with the selected source. It provides no proof that a user authorized a task or that any external action occurred.

A separate [browser session](tests/browser-draft.mjs) saved the two-credit policy, reopened it after reload, confirmed the restored value in the editor and previewed a three-credit child. The browser and agent received the same content digest under different simulated ledger records.

The [private flow trace](build/private-flow-report.json) records one encrypted edit write against a simulated ledger and resumption in both directions between native and portable instances. The [verifier](verifier/private-flow.mjs) rebuilds the edited kernel independently and checks the browser preview, agent receipts, step order and emission digests. The test refuses unrelated revisions, changed state, the wrong principal, invalid graphs and malformed requests.

### Compiler checkpoint interface

Replay a revision with `expectedSource`, `checkpoint`, `checkpointBlake3` and `view` set to `bundle`. For another edit, use the same checkpoint with `view` set to `edit` and add `edits`. Conflicts and stale pins are rejected. There is no automatic merge. A batch permits up to 32 edits and the history permits up to 128 operations or 16,000 encoded bytes. The candidate must boot before its edited transitions can execute.

| View | Result |
| --- | --- |
| graph, model | Build dependencies, source pin, machine definitions and interactions |
| handoff | Produce the sealed draft plan and optional private uploads for a verified preview |
| function | One function by zero-based index excluding imports |
| run | Execute one transition using prism, state and event |
| testnet | Compare every declared state and event combination against the running export |
| receipt, bundle | Generate the candidate, with optional complete bundle |
| artifact | Read a base64 part by path and zero-based index |
| component | Generate the WASI command, its descriptor and the matching release receipt |

In [the compiler](build/editor.png), **Edit a private revision** previews the title, rebuild button label, route, transport size or client name. The [service editor](build/projection-editor.png) offers named projections and editable constant fields. The editor can extend a restored private revision or reset to the base. Saving and reopening by ID use the same protocol as agents. The [state editor](build/machine-editor.png) lists all nine built-in machines, their initial state and the edges of the selected machine. Choose an event and a new destination to preview a transition. Preview executes the generated kernel with all host calls denied. It compares all 81 state and event pairs with the model, including unavailable transitions. Editing the choice invalidates the preview. Creating new states and events still requires model authoring outside these controls.

The **Runtime reader limits** menu uses the same numeric ranges advertised by both MCP edit interfaces. The four settings control release component digits, query alias bytes, ordinal input bytes and case folding input bytes. For example, use `{"op":"setReaderLimit","setting":"releaseVersion.maxDigits","value":2}` in the edits array. The compiler restricts changes to existing reader fields declared in the edit schema and checks each bound again during lowering.

The [reader test](build/reader-report.json) uses disposable private storage. Chromium previews, saves and reopens the change. The [independent verifier](verifier/reader.mjs) checks the restored model and the SDK preview against the same checkpoint, then assembles the revised kernel. Diagnostic exports exercise eight patch decisions in the original and edited kernels on both engines. This test covers the release number reader. The model's separate semantic version grammar remains unchanged.

The [browser trace](build/diagram-report.json) extends a saved title, resource label and Testnet case with a fourth edit. The compiler's `summon` event moves from `Idle` to `OfflineReady` in the fork. The unchanged parent moves to `Active`. The browser reopens the revision after reload and both execution engines run the recovered bundle. The [independent check](verifier/diagram.mjs) replays the four edits, checks their reference digests, assembles the edited kernel separately and exercises every transition pair. These records use disposable identities and a simulated ledger.

### Portable machine component

Use the candidate's `prism_compile` tool with `action` set to `rebuild_workspace` and `context.view` set to `component`. The response includes `componentBase64`. Compare its byte length and BLAKE3 digest with `machineComponent` in the edge manifest. The descriptor includes the embedded kernel SHA-256. For smaller responses, use the `artifact` view and the top-level path `/artifacts/prism-machine.wasm` with `context.index` starting at zero. A private agent can also use `build_revision` with the artifact view, reference and index. This path names a generated MCP output. It is outside the 42 static assets.

The [component compiler](src/component.rs) embeds the same core kernel and denies every host call. The [WASI CLI 0.2.0 command](https://github.com/WebAssembly/wasi-cli/blob/v0.2.0/wit/run.wit) checks the configured part size and every state and event pair. Its [component interface](https://component-model.bytecodealliance.org/design/worlds.html) also exposes `transition` and `part-bytes`. It cannot access the user's account, network or ledger. Rank 38 permits only portable standalone Core modules on the direct WASM staging route. An isolated signed test confirmed rejection of a component part with no ledger write.

The [independent assembler](verifier/component.mjs) builds the wrappers in WebAssembly text and verifies byte equality. The [execution report](build/component-report.json) compares the candidate with a four-edit revision, including 81 Wasmtime calls per build, first and last MCP parts and a deliberately incorrect size expectation. The [policy tests](tests/component-policy.mjs) rejected ten malformed definitions, including an attempted host grant. The reconstructed component is in [machine.wasm](build/machine.wasm). Run it in the independent verification environment with `wasmtime run build/machine.wasm`. Inspect the interface with `wasm-tools component wit build/machine.wasm`. Neither tool participates in Prism's own generation.

### Studio and SCM review

Studio runs Testnet for the operations in the form. It checks the statement framing, current parent, summary, operations, absence of staged artifacts and signing key before submitting a graph proposal. Release preparation method names in the schema are excluded from the graph operation selector.

SCM limits signing to the visible queue and rejects stale revisions. The top action checks that the same actionable proposal remains selected after refresh. If another proposal replaces it or the filter changes the selection, review the refreshed queue before trying again.

### Graph preview

The [built-in J-24 check](src/journey-runtime.js) reads the public queue afresh, ignores superseded proposals and requires an unambiguous candidate on the current revision. It checks both preview headers and the private cache policy. The browser retains a short record for the current page only after the approval receipt and the prepared promotion agree with the selected candidate. The approval log index, approval identifier, operations digest, target, version and parent must still match at the time of the check. Testnet itself has no operation to request an approval, sign or deploy.

The [disposable review](build/preview-report.json) exercised a queue with two proposals, one delayed approval and an intercepted deployment. It then ran browser Testnet in the same page. J-24 confirmed the second proposal with no additional ledger writes. This third run is a separate observation. It is not added to either the anonymous or member totals. The [fault checks](tests/review-runtime.mjs) reject 24 journey faults and nine mismatched or malformed requests to sign. They cover the selection and statement checks, without proving that a real publisher can activate or roll back a release.

Open `/?candidate=<candidateUuid>#scm` for an eligible graph proposal on the current parent. The [preview adapter](src/preview.js) requests the public queue from the same kernel. The `release.preview` model selects a unique, admitted proposal. The response includes the UUID and revision headers, escaped operations and a private no-store cache policy. Malformed and duplicated parameters return 400. Unknown and superseded proposals return 404. Preview uses the active shell. It never boots proposed executable bytes.

### SCM handoff

In the compiler, preview an edit, enter a summary and a JSON array of graph operations, and choose **Review draft**. Inspect the changes before selecting **Save SCM draft**. In SCM, **Refresh Drafts** loads the saved operations under **Proposed changes**. The **Review build** control will replay the checkpoint and compare the generated files with the private copies. [Example from the isolated fixture](build/handoff.png). Each signing attempt repeats verification. The release flow currently refuses staging because independent approval is missing. The candidate preview diagnostic also needs a confirmed revision from the publisher. A generic HTTP 200 cannot prove which candidate was served.

Agents can request `view` set to `handoff` with the preview's `expectedSource`, `checkpoint`, `checkpointBlake3`, the proposed `operations` and a short `summary`. The default result contains the plan. Include a zero-based `index` to fetch one upload or set `includeUploads` to true for all parts. Execute the private upload requests only when saving is intended. Match the returned path, chunk index and digest to each manifest entry. Copy the confirmed sealed part's `rekorUuid` into its `recordUuid` in `finish.arguments.artifactManifest` and store the header last. Any missing receipt leaves the save incomplete. The three files are the change history, UI model and generated controller. The builder takes its input from the checkpoint. Caller-provided Testnet telemetry is rejected.

## Verification

| Check | Observation |
| --- | --- |
| Build | The independent wasm-tools assembly matched the generated executable byte for byte. All 185 control bindings were inspected. Chromium registered each of 157 listeners once for both the original and edited models. The vector exports passed 1,077 scalar comparisons. Sixteen integrity mutations were rejected. |
| Control plane | [Seven documents](build/plane-report.json) matched the served assets on both native and portable engines through MCP and GraphQL. Independent digest calculations checked the chunk tags, UTF-8 lengths and emission receipts. Five conflicting inputs were rejected. |
| Admission and discovery | [Isolated Chromium HTTP probes](build/admission-report.json) checked J-20, J-22, J-23 and J-25. They cover all nine intent contracts, admissible controls before and after planted defects, client metadata, disabled dynamic registration, refused private-network redirects, an unsupported grant, JWKS, Testnet and an absent ledger proposal. They do not establish provider login. |
| Runtime services | The [service review](build/services-report.json) covered 7,822 direct cases, rejected 187 invalid definitions and exercised path and model changes and cold recovery. |
| Candidate Testnet | 52 of 52 planted defects caught. The empty concern was rejected for missing fields. All 81 state and event combinations matched on both runtimes, including 54 undefined transitions. A changed model against a stale kernel produced one mismatch. |
| Anonymous browser Testnet | 26 positive diagnostics, 3 failures and 8 missing out of 37. J-13 was blocked by J-14. J-14 lacked a signed-in principal and J-24 lacked a confirmed candidate revision. The remaining eight cover durable SCM, personal Prisms, release handoff and onboarding. Several diagnostics are structural. They cannot qualify entire user journeys. |
| Testnet controls | [J-13](build/diagnostics-report.json) checked all 13 prerequisites, registered targets, orphan controls and 40 rendered color pairs. Primary text must reach 7 and the other modeled text must reach 4.5. A second run replaced a control and matched the primary ink to the canvas. Both changes were detected, the user settings were restored and the patch action stopped. This probe checks refusal while the prerequisites fail. |
| Navigation and media | [Ten Chromium probes](build/navigation-report.json) exercise keyboard navigation, focus, canonical context resolution, semantic links, stream discovery, app installation, pinning, Media Session playback and pause, profile settings, notification suppression, 40 theme contrast pairs, in-browser compilation and clipboard readback. The two lowest observed ratios were 6.12 in light mode and 7.64 in dark mode. |
| Independent browser probes | Two Chromium contexts tested J-30 through J-33 with disposable keys and an isolated ledger. Enrollment persisted, duplicate handles were refused, a private profile survived clearing preferences, provider-fixture unlink invalidated login and assistant revocation denied a fresh request. Only Google tokeninfo was simulated. These are scoped checks. |
| Resource projections | All nine built-in contracts agreed over MCP resource reads, the resolver tool and GraphQL. Discovery needed no ledger calls. Reads used the ledger fixture. A signed-in Chromium account matched its profile and namespace identity. The anonymous diagnostic cannot verify account identity. |
| Studio | [J-12](build/studio-report.json) projected 16 graph operation choices, edited a typed field, evaluated the change, ran Testnet, and submitted a signed graph proposal using a disposable contributor. A substituted Testnet case, altered signing bytes and an edit after preparation caused no writes. |
| Queue | [J-10](build/queue-report.json) installed SCM from the publisher catalog and sorted two fixture proposals. Searching for the superseded one and changing the selection during refresh each resulted in zero requests for signing material. |
| SCM | [J-26 and partial J-29](build/handoff-report.json) covered a signed graph rebase with disposable keys, confirmation before dismissal, 19 encrypted parts recovered after reload, private model replay, controller tamper rejection and refusal to stage an unapproved bundle. No publisher ledger was used. |
| Custody and assistants | [J-07, J-08, J-16 and J-17](build/profile-report.json) confirmed the same disposable vault key before and after export, profile and contact readback, a 160-pixel avatar in three views, a contributor assistant and denial of private access after revocation. The export was deleted after checking the permitted fields. |
| Sharing | The [J-27 capability checks](build/grants-report.json) exercised the MCP routes and version classifier. A named reader accessed an inbox and a stream reader ran a shared Prism. A second reader and an anonymous caller could use the explicit stream wildcard. Both were refused for the named inbox. Expired and cross-resource grants failed. The test used a shared fixture without a private draft key. |
| Identity isolation | A fresh simulated user and assistant were absent from the anonymous snapshot. Anonymous account, role and inbox probes returned 401. Both cross-namespace probes returned 403. The public model and regenerated bundle omitted the private directory. [Directory probes](build/directory-report.json) also confirmed role and revocation checks with disposable keys. |
| Personal publishing | [J-27 and J-28](build/personal-report.json) enrolled a disposable Chromium account, saved a private model over MCP, signed a personal commit with the fixture vault, confirmed unchanged system revision and reopened the private app in a fresh page. The model digest matched the media receipt and executing module, and the sandbox displayed the transition from Unbound to Bound. |
| Flow resumption | The [browser run](build/browser-report.json) and [fresh worker](build/flow-report.json) both executed MJ-38. They returned matching workspace data over HTTP and MCP, resumed the same checkpoint after three seconds and rejected an altered copy. The causal witness was a fixture. |
| MCP discovery | The [ADR 42 protocol probe](build/machine-report.json) compiled 33 input schemas and listed 29 anonymous tools, 22 resources, 10 templates and five prompts with zero outbound requests. It also checked negotiation, GET refusal, notifications and matching resource and tool responses. ADR 42 groups MJ-15 through MJ-18. Their individual assignments in the candidate are proposed. |
| Agent pipelines | The [ADR 30 probes](build/pipelines-report.json) exercise compiler digests, Testnet, PATCH reconciliation, access to storage and inboxes, preparation of pod operations, isolated UML guest execution, encrypted branches and three rebuild views. The [independent check](verifier/pipelines.mjs) reconstructs both source and checkpoint digests and the HTML artifact. The MJ-01 through MJ-10 assignments are proposed. Storage put, delete and message send prepare operations only. |
| Proposed machine journeys | The [isolated runner](tests/machine-routes.mjs) reads 34 additional contracts from the operating context and makes 76 public MCP calls plus four discovery GET requests. The [independent reviewer](verifier/machine-routes.mjs) checks each step, including refusal codes, the captured public Testnet compilation, byte slices, emission tags, seals and private edit digests. The assignment of each ID is provisional. |
| Service worker | An in-memory harness checked seven public files offline, 17 bypass cases and refusal to save a private response. [Chromium](build/offline-report.json) installed the service worker, reloaded Home and Settings offline and cleared the console cache while preserving unrelated storage. |
| Catalog and persistence | [J-21 and J-28](build/persistence-report.json) exercised schema fields, profile reload after clearing browser preferences, provider selection, two linked identities, the OAuth key selector and MCP readback. All 12 Prism summaries matched. The model generates the catalog count, app versions and nested digests. The test uses simulated Google token information and a Prism client. Live Google and ChatGPT account authorization remain unverified. |
| Graph preview and causal confirmation | [J-24](build/preview-report.json) rendered the contributor change and rejected four invalid or superseded requests. With one approval hidden from the simulated index, preparation returned “Approval required.” The browser retried and obtained a matching promotion statement after visibility returned. The independent verifier checks the contributor and approver signatures with different disposable public keys. The harness intercepted deployment. |
| Signed fixtures | Disposable keys exercised rejection without a commit and acceptance of a small positive graph change. An encrypted edit survived fresh host and Chromium reload tests. Provider and ledger tests use isolated fixtures. |
| Stage | Admission accepted 39 of 40 non-evidence assets. Runtime capabilities failed Rank 30. The two pending evidence records were excluded. |
| Standards | The kernel rejected release evidence. The independent run exercises 36 scoped profiles including the WASI command and a configured disposable OpenID issuer. The WebAuthn evidence covers a local virtual authenticator. |
| Rollout | In a [temporary offline slot](build/rollout-report.json), fresh native and portable processes each booted the parent, ran 81 transitions on the candidate, and booted the restored parent. Both activation and rollback refused stale or damaged input. A [separate verifier](verifier/rollout.mjs) reconstructed the parent and checked the kernel and the inventory of 41, 42 and 41 files across these reads. Publisher activation and rollback remain unverified. |

### Executable flow model

Prism derives flow creation, the dependency checks, event processing, checkpoint verification and emission receipt verification from five new service projections. The control document at `/artifacts/flow-control-model.json` supplies state names, allowed transitions, guards, credit policy and required release dependencies. The compiler checks the declared guard names against the service expressions and compares the events with the MCP schema. The [compiler](src/services.rs) and [independent assembler](verifier/services.mjs) implement conditional evaluation, bounded mapping, indexed dependency closure, integer division and record refresh. A task ID becomes an index key only after the runtime prefixes it with `id:`.

For a new flow, call `prism_flow_run` with `action` set to `create`, a unique `flowId` and an array of steps. Each step needs a unique `id`. Use `requires` for prerequisite IDs. To advance, pass the last complete result in `flowState` and an `event` object with its `type`. Keep the returned checkpoint even if the short-lived cache is available. Compare `transitionApplied`, `refused`, `code` and `dispatchedStepIds` before executing work.

| Event | Behavior |
|---|---|
| `dispatch_ready` | Dispatch eligible steps in input order up to the available credits. In-flight steps count against that limit. |
| `await_causal` | With `stepId` and `effectAccepted` true, record that a dispatched effect is awaiting evidence. |
| `step_confirm` | Accept a witness for a dispatched or waiting step once. An undispatched step or a repeated confirmation cannot advance the counters. |
| `step_backpressure` and `step_reject` | Requeue a retryable step, reduce credits and enforce the delay against the host clock. A nonretryable rejection or exhausted failure budget opens the circuit. |
| `compensate_flow` | With `compensationRequested` true, record the compensated terminal state for a step awaiting proof. The transition itself performs no external compensation. |
| `close_flow` | Close a fully confirmed flow and emit its closure event. Consumers that previously relied on automatic closure after the last confirmation must now send this event explicitly. |

The [execution traces](build/engine-report.json) record 34 events on each engine with a controlled host clock, GraphQL and MCP parity, four altered checkpoints, seven invalid task graphs and a reverse-ordered 128-step chain. The [independent verifier](verifier/flow-engine.mjs) reconstructs each expected step, idempotency key, credit balance, delay, checkpoint, receipt and closure event. The [policy test](tests/flow-policy.mjs) rejects 14 inconsistent definitions and 13 invalid typed edits. A private model with two initial credits and a one-failure threshold executed on both engines. The public candidate retains four initial credits and a five-failure threshold.

These checks cover local state transitions. A digest validates the supplied content. It does not authenticate a user or establish that a checkpoint is the latest version. The runtime cannot guarantee exactly-once external effects across concurrent replays without a durable authority enforcing idempotency. The retry deadline covers a delayed redispatch. Recovery of a tripped circuit and external rollback remain separate operations.

The editable `flow.confirmed` rule finds the first dependency with the requested ID and checks its state and witness fields. It tests the presence of a witness. Independent confirmation by the publisher ledger is still required. The `flow.checkpoint` projection removes the previous digest, receipt and transient event before computing the canonical record digest and issuing a new receipt. The [independent record checks](verifier/records.mjs) include duplicate IDs, stale fields and a Unicode label. The receipt path still calls inherited hashing routines.

The [private flow revision](build/flow-edit-report.json) removed the tag-only option from the `flow.confirmed` rule using the `setProjection` operation. On each runtime, a dependent step stayed queued with zero attempts when its predecessor had only a tag. A log index or artifact ID allowed the dependent step to run once. The same three cases on the parent each dispatched once. Each checkpoint was read back over MCP. The [independent verifier](verifier/continuity.mjs) reproduced the revised source, checkpoint digest and kernel using the sealed parent and model edit. The stricter rule was confined to this test revision.

The [journey runtime](src/journey-runtime.js) counts the entire model inventory, lists missing, repeated and unknown identifiers separately, and excludes repeated successes from the pass count. For MJ-38, the model declares the flow, the two dependent steps, the wait interval and the transport sequence. This diagnostic sends anonymous requests to the same origin. The [independent check](verifier/continuity.mjs) compares raw responses and both saved and restored states across the browser and fresh worker. It recomputes the checkpoint digest and emission tag. The [fault tests](tests/journey-runtime.mjs) use a simulated clock for nine malformed policies, ten response faults and six inconsistent inventories. Both recorded observations used real elapsed time.

The [standards report](build/standards-report.json) separates observed profiles from standards-wide conformance. The [rebuild statement](build/reproduction-provenance.json) records an unsigned isolated reproduction using the [SLSA provenance format](https://slsa.dev/spec/v1.0/provenance). The independent worker regenerated the bundle, core kernel and component through MCP. Their hashes appear in the unsigned rebuild statement. The [in-toto statement](https://github.com/in-toto/attestation/blob/main/spec/v1/statement.md) check verifies the first signed workspace chunk using a disposable key, including the DSSE signature, UORC frame, receipt and admission seal. It grants no release authority. The [integrity test](tests/observation-integrity.mjs) checks altered observation reports. The [journey matrix](build/journeys-report.json) distinguishes internal diagnostics from independent observations. All 37 browser entries now have a scoped probe. All 49 machine IDs have scoped observations. MJ-38 has a supplied definition. The other 48 are proposed assignments. The proposed assignments need publisher review. A probe may cover only part of a journey. The isolated tests cannot establish live provider, ledger, signing or promotion behavior.

The controlled language check covers all 53 decision records. It verifies identifiers, the reviewed vocabulary, statement length, prohibited words and prefixes for formal claims. Nine negative inputs exercise these constraints. This does not establish the truth of a claim or full ASD-STE100 compliance.

The release verifier executes all 36 profiles again in a fresh isolated host. The second pass recompiles through MCP and checks the complete stored record for each validator, including its artifact, package, inputs, mutations, outcome and scope. It preserves the invocation identifier of the earlier unsigned reproduction and recomputes its subjects, parameters and dependencies. The checks refuse a substituted negative input digest for each profile. This replay establishes repeatability for those checks. Standards-wide conformance and publisher evidence remain open.

At entry, the independent standards runner and release gate check the exact dependency tree with Node built-ins. The [preflight](verifier/dependency-tree.mjs) pins the manifest and lockfile, then creates a clean installation from the npm cache with network and lifecycle scripts disabled. It compares every regular file and link target, including transitive packages, against the installed tree and a reviewed development digest. The current Linux installation had 7,210 entries. This check detected a modified module with unchanged metadata, an added file, a redirected link and a missing module. It runs outside the generated kernel. The isolated self-rebuild does not need npm or the validator installation.

The independent inspector uses a separate standard assembler, SHA-256 and BLAKE3 libraries, HTML and JS parsers and a pinned local policy. The output hashes are regression pins created during development. They carry no independent publisher signature. The verifier currently handles pending evidence and fails closed. It cannot issue a release approval or authenticate future production evidence. The [release report](build/release-report.json) lists outstanding work.

## Reproduction

The independent verification environment here uses Linux, Node 22.23.2, the locked dependencies, Playwright Chromium, wasm-tools 1.258.0 and Wasmtime 48.0.1. Use the initial install below to populate the npm cache. A different platform, changed lockfile, missing cached tarball or extra file in node_modules can stop verification. Keep the exact installation separate from other development tools. The candidate package includes the original release files for the rollback fixture and the last good 7.9.0 WASM as a reference for service comparisons. For optional seed migration, extract the original supplied archive at the workspace root with its top directory stripped and verify SHA256SUMS. The archive's legacy scripts are unnecessary for normal replay.

```sh
node tests/replay.mjs build/bundle.json --portable
npm ci --legacy-peer-deps --ignore-scripts
npm run build
npm run inspect
npm run verify
```

The first command needs only the trusted bundle, tests/runtime.mjs and tests/replay.mjs. The isolated replay log was produced with filesystem permissions limited to those files. The normal build checks the pinned seed and rebuilds from models/workspace.json. A fork can be created with `node bootstrap/rebuild.mjs build/bundle.json path/to/changed-model.json`. Forks have separate content-addressed filenames. The test suite includes negative assertions that incomplete candidates are rejected. The verify command reruns the test suite and evaluates release evidence. It currently exits 2. The standalone `npm run standards` command also exits 2 when profiles are incomplete.

For seed maintenance only, `npm run seed` recreates the runtime library with Rust 1.97.1, wasm32-unknown-unknown and wasm-tools 1.258.0 using the verified archive. Seed changes require fresh review of the pins. The [test log](build/check.log), [independent report](build/independent-report.json), [candidate Testnet observations](build/testnet-report.json), [browser results](build/browser-report.json), [stage report](build/stage-report.json) and [rollout report](build/rollout-report.json) accompany this build.

### HTML and controller admission

The [document check](build/documents-report.json) exercises the public standards request in two engines. The previous check inspected the first 98,304 bytes of the page. A button crossing that boundary could be rejected for missing a role while an unbound button beyond it escaped the check. The model now directs three observations on the full document. They check markup, a provenance marker and the controller reference. The first two still use inherited readers. The compiler reserves sixteen additional WebAssembly memory pages for this observation, isolated from its literal pool. The policy rejects an empty page and any page over 1 MiB. The current page uses 130,773 bytes.

The [independent comparison](verifier/documents.mjs) reconstructs six documents. Moving a valid button across the old boundary triggers only a manifest digest mismatch. A late unbound button, a late inline style, a missing controller and a document over the limit each trigger a separate markup finding. The standards request still reports two problems with pending evidence and rejects host dependencies and incomplete graphical authoring.

The model defines a shared role decision for the controller, service worker and page. The chunk and complete-file adapters generate the diagnostic code and message from that decision. A service worker cannot touch the DOM. A manager cannot install a fetch handler. A complete manager must include event bindings, emission verification and release operations. These marker checks cannot establish that a handler executes correctly. The separate Chromium tests exercise behavior.

### Enrolled browser Testnet

The [member run](build/member-report.json) uses a new disposable key, simulated ledger and no provider token. It enrolls and reloads an account, compares its profile and key to the authenticated principal, and runs the console's own Testnet. J-14 passed against the simulated authorities and cleared the last prerequisite for J-13. The browser reported 30 of 37 positive diagnostics. J-24 had no candidate to preview and six journeys had no built-in observation. The [independent check](verifier/diagnostics.mjs) compares this run with the anonymous failure, including all rendered contrast samples. Neither result attests a real provider sign-in or deployment.

The [account observations](src/account-journey.js) compare the saved enrollment and profile actions with the authenticated account after reload. A per-tab marker contains a random page ID and model and identity digests. The profile marker also contains a digest of the published snapshot. These values are linkable while the tab remains open. They are untrusted hints and carry no signing authority. Missing hints, a locked account or a different holder leave the journey unobserved. Testnet makes no duplicate enrollment or profile writes.

In the member run J-30 confirmed a claimed handle, the same key before and after the availability check and an authenticated identity. The [separate onboarding test](tests/onboarding.mjs) attempted a duplicate handle in a second browser context. J-31 matched a private profile against its published snapshot and owner projection, then checked the unauthenticated denial. The [negative tests](tests/account-readback.mjs) exercise 34 invalid session, ledger, profile and access states. The run does not prove a real publisher ledger or third-party identity. Six missing member observations cover SCM handoff, personal namespace publication and launch, release assembly, identity linking and assistant delegation.

### Resource access and replies

Eight further projections implement the effective role, private read decision, release approval scope, candidate lookup, authorization header removal, draft key selection, request key hint and authentication challenge. The model combines direct and resource-bound role ranks and takes the highest applicable rank. A delegated identity without a scope receives no default grant. Approval requires an explicit boolean role flag. Operator approvals still consult the inherited conflict check. A public-key hint extracted from a request is not a verified identity.

The [service checks](tests/services.mjs) compare the new actions with the archived implementation on 103 cases. The [independent observations](verifier/records.mjs) also check malformed role flags, precedence, credential redaction, scopes, missing candidates, protocol status and challenge headers. These checks use disposable fixtures.

### Local passkey check

The profile offers **Register passkey** and **Verify passkey** after enrollment. This optional check verifies possession for the current account on the current device. The browser requires the authenticated subject and public key to match the unlocked account. It stores the credential ID, public key and counter under a digest of that identity. It checks a new assertion before committing registration and compares the previous record in the same transaction as each update. A passkey grants no provider session or release authority. The existing account key remains necessary.

The [browser test](tests/passkey.mjs) uses a disposable Chromium CTAP2 authenticator. It repeats verification after a reload and confirms that ten failed requests leave the stored binding unchanged. The [separate verifier](verifier/passkey.mjs) reads the [public responses](build/passkey-report.json), parses the CBOR registration, reconstructs the P-256 public key comparison and checks both ES256 signatures, origin, relying party hash, credential ID, challenges, flags and counters. The tested [WebAuthn profile](https://www.w3.org/TR/webauthn-2/#sctn-verifying-assertion) uses none attestation. It provides no device provenance or hardware test. This is a local check and cannot authenticate remote requests by itself.

### Request and decision models

Nine additional projections assemble MCP results, select an account token, evaluate a graph change, check a URI, format promotion and admission replies, check admissibility, match an approval and locate the token for a linked identity. The identity lookup requires an issuer and subject and returns the matching token for subsequent verification. An approval requires both a candidate UUID and release digest and a permitted approver. No new role is granted by either lookup.

The method for a named GraphQL result accepts a response name from the parsed request and skips reserved JavaScript property names. The [bootstrap checker](bootstrap/inputs.mjs) now checks observer signatures before substitution. The general admission evaluator and URI reader remain inherited dependencies. [Direct comparison](tests/services.mjs) added 87 cases and the [independent host](verifier/records.mjs) added 30 observations.

### Private workspace journey evidence

The [personal session](build/personal-report.json) enrolls a disposable key, saves a private profile, publishes a private Prism from an MCP draft and reloads the page. It pins and launches the published app. The built-in Testnet then reads the namespace twice and repeats the observed transition in the isolated runtime. The same disposable account receives a publisher-issued maintainer role in the isolated directory. It submits a private graph draft and reviews a second graph submitted by a separately generated contributor key. The [reviewer](verifier/studio.mjs) checks both Ed25519 signatures, the different public keys, proposal operations, parent revision, approval and preview evidence. Deployment is intercepted before it reaches the worker. The authenticated session now includes the verified public key when present so the browser can match the enrolled owner after a role change. The report records 36 of 37 passing with J-29 staged release absent. The separate account session retains its own totals.

Before signing, the browser checks the namespace, selected model identifiers, visibility, revision calculation, DSSE framing, subject digest and receipt against the returned statement. These checks bind public metadata. They do not independently decrypt the prepared ciphertext. The authenticated browser compares the publication receipt with a fresh ledger row after reload and checks the unchanged system revision. It checks the app frame sandbox and receipt, control selection and replayed module and transition. Session storage retains hashes and a per-page random identifier. The [negative tests](tests/personal-readback.mjs) reject 59 changes to the statement, receipt, session or observations. All ledger writes in this test use the disposable fixture.

### SCM confirmation and readback

The [SCM observer](src/scm-journey.js) checks the graph statement, candidate receipt, current draft record and visible queue. The browser attempts dismissal only after the queued operations and revision match the reviewed change. It checks the dismissal receipt and reports an unconfirmed cleanup. This protects against a newer draft observed before dismissal. The ledger does not offer an atomic conditional delete, so a concurrent change between the final read and the dismissal remains a risk.

The [isolated handoff](build/handoff-report.json) loads a stale private graph, confirms rebase to the live revision of the simulated workspace, submits into the test queue, and checks that the draft is gone and the queued graph still matches. The release exercise verifies multipart reconstruction. It must report J-29 incomplete when independent verification is pending. No release parts were staged. The [fault tests](tests/scm-readback.mjs) exercise 43 cases including changed approvals, operations, draft records and dismissal acknowledgments.

### Identity and delegation

Step 4 offers a separate action to register a temporary contributor and revoke it. The browser checks the registration and removal against fresh reads. If validation fails after registration it attempts cleanup. If removal cannot be confirmed it warns the maintainer. The observation keeps only a digest in memory. The [readback tests](tests/delegation-readback.mjs) reject 32 faults. The controller checks include five defects inserted near the end of the script.

For the optional unlink check, enter the same provider token again. The test checks that the matching issuer and subject disappear and the contact with the same email survives. These browser checks used a disposable issuer, account and ledger. They do not establish real provider access or persistence on the publisher's deployment.

### Controller admission

The model defines ten ordered script checks, the rank-specific marker test and the public namespace exceptions. The namespace reader folds the scheme and checks the exact authority. It returns the byte position of the first private authority, including one that follows an allowed URI or multibyte text. Both engines ran sixteen authority cases. Two additional service projections covered 52 cases. The verifier independently checked all ten script diagnoses and the precedence of competing rules. The compiler and its support code still count toward imported dependencies.

### Publisher sign-in

The optional OpenID code flow uses the model at `runtime.issuer`. Its discovery document describes the configured service. Without a binding the existing OAuth metadata omits the OpenID scope and the identity endpoints refuse issuance. Only clients registered by the publisher with a unique client ID, exact HTTPS return address and signing algorithm may request sign-in. They receive the public subject and no additional role. A signed access token is scoped to UserInfo.

The browser signs a short-lived proof with the selected custody key. The kernel resolves the active subject from the private directory and constructs the two distinct claim sets. The host checks the proof, S256 verifier and projected fields. It consumes the authorization ID in a storage transaction before signing. The model compiler reserves three pages for literals and keeps the document buffer separate. The browser consent script and key and storage adapters are still host code.

The publisher must bind `PRISM_OPENID` privately to an object with publisher `uor://uor.foundation`, a `clients` list of `client_id`, `redirect_uri` and `algorithm` records and a `keys` map indexed by RS256 and EdDSA. Each WebCrypto pair must have a nonextractable signing key and an exportable public verification key. Its `storage` interface must serialize transactions across all issuer replicas with atomic get, put, delete and ordered prefix listing. Client registration, directory changes, key rotation and distributed store durability require publisher verification. No signing key belongs in the workspace or an HTTP request.

The [browser test](tests/issuer.mjs) provisions disposable keys and reopens a private SQLite database for each transaction. Its [receipts](build/issuer-report.json) cover both signing algorithms, consent, denial, replay, revocation and 25 refused requests. The [independent check](verifier/issuer.mjs) verifies signatures, key IDs, issuer, audience, nonce, time relationships and UserInfo. It evaluates archived evidence. This is a scoped [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html#IDTokenValidation) and [Discovery](https://openid.net/specs/openid-connect-discovery-1_0.html#ProviderMetadata) check. It does not certify an active issuer or a third-party account login.

### Account and ledger projections

Eight more services define the alphanumeric and pattern grammars, case-insensitive detection of regex keys, ledger lookup groups, keyed record updates, account lookup requests, staged admission evidence and linked identity checks. The continuation selector and register addresses belong to the sealed interface. The model can edit the emitted request and group size. Four additional compiler refusal tests cover oversized or empty groups and undeclared update targets.

A receipt sealed for the 7.8.0 admission controller is invalid under 7.9.0. The test verifies the converse using the historical executable. Provider expiry must be an integer or its canonical decimal representation in the signed 32-bit host clock range. The old reader silently joined digits across punctuation. Empty account subjects and binding nonces now fail. The clock interface needs a wider representation before 2038.

### Signed cross-OS identity

J-14 requires a [signed comparison](build/interop-report.json) in addition to local custody, authenticated account ownership, a profile readback and the public Prism contract. The private publisher binding `PRISM_IDENTITY_PEER` supplies the publisher name and three grant-aware readers named `namespace`, `local` and `peer`. Each has a distinct pinned Ed25519 public key in base64url and a `resolve` method. The peer URI names a different OS. The publisher must configure these readers from independent authoritative records and check grants before sharing any subject. The HTTP caller cannot supply keys, a peer endpoint or a subject.

The [adapter](src/interop.js) accepts a 32-byte client nonce on authenticated POST requests to `/oauth/identity/projections`. It adds a fresh server challenge and reads the namespace twice, bracketing the two OS projections. Each reader signs a JSON array containing the type, audience, namespace, projection URI, step, nonce, challenge, SHA-256 digest of the JSON array of nonce, challenge, subject and public key, current authority revision, status, issuance and expiry seconds. The four signatures must agree on one active binding. The adapter rechecks account ownership, keys and expiry before returning a private, uncached receipt.

The [independent verifier](verifier/interop.mjs) checked eight signatures across two runs with the same browser nonce. Fault tests refused 31 requests, including revocation at every step, mismatched keys, stale challenges, changed authority, duplicate signers and unauthorized subject selection. The enrolled test uses an isolated ledger and disposable authorities. Testnet refused anonymous access to the external OS. Actual publisher anchors and a granted peer remain unverified and block release.

### Modeled responses and cache transitions

The model selects resource or GraphQL output for compiled artifacts. It defines successful replies and structured errors for direct GraphQL, GraphQL over MCP and ordinary tool calls. The compiler consumes request state after constructing one reply. The release model builds the predicate for channel promotion or approval, preserves other pending state and requests a digest of its canonical form. The cache model converts a pending read into invalidation and supplies an empty result on resumption. The downstream edge dispatcher still contains inherited logic.

The [direct checks](build/services-report.json) compare 133 additional cases with the archived kernel, including retained cache keys, request identifiers, cleared routing state and the exact vocabulary offsets of three artifact kinds. The compiler accounts for retired fields in the vocabulary. The [independent assembler](verifier/records.mjs) exercises 25 more observations, including response structure and pending predicate state.

### Release authority

The release model compares a three-component version with an optional leading v. An operator can advance the patch component within a single major and minor version. The review model checks resource grants, changes to policy and role assignments, and staged kernel or head artifacts. Signed ledger approval records use a separate verification path. The decision helpers receive the authenticated identity from the caller. They do not verify credentials themselves.

An independent negative test found that the old rank helper assigned contributor rank to an empty actor. The new helper requires a UOR identity URI. It refuses anonymous roles and any explicit authentication flag other than the boolean true. A trusted internal reader can omit the flag. A private owner match uses the same identity guard. The maintainer check requires a boolean. These changes affect isolated malformed records. A reachable live authorization failure was not established.

The version tests check 16 parsed values and all 256 ordered pairs in each engine. Independent records include approval and scope decisions under valid and malformed identities.

### Dynamic controls

The UI model now names 33 dynamic controls. These include the app drawer, pins and favorites, media controls, subscription changes, user-linked account rows, draft review and signing, and typed operation fields. Each definition specifies an event, a sequence of effects, a gesture requirement, concurrency and error presentation. The runtime exposes 38 effects. The binding contract limits each renderer to its own effects. User gestures are required for account changes, release actions, publishing and dismissal. The [migration](bootstrap/rows.mjs) checks the legacy callback hashes and discards their bodies.

The [independent inspection](verifier/rows.mjs) compares the emitted row definitions and captured inputs with the model and reviewed ports. Two functions in the generated controller register event listeners. The static and dynamic binding interpreters and their browser services remain executable host code. The [control tests](tests/rows.mjs) check the order of effects, synthetic gesture refusals, disconnected controls, overlapping clicks, invalid definitions and missing runtime transitions. These unit tests supplement browser journeys and cannot establish full journey coverage.

### Query argument readers

Four span rules model parenthesis balancing, two variable lookup conventions and quoted text. The dispatcher looks for a direct field before a variable alias. The admission reader checks the alias first and retains the archived 64-byte name limit. Three service projections resolve an argument, select the first populated identifier and return a conditional resource response. These readers implement a subset of GraphQL. They do not establish full GraphQL conformance.

Each engine ran 141 reader cases. The separate service comparison covered 126 more combinations of queries and variables. The independent assembler exercised 12 additional decisions including a mismatched resource digest.
