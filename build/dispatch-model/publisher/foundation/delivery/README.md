# Prism 1.52.0 Foundation issuer · revision 4 candidate

Revision 4 prepares the first Foundation appointment from signed enrollment evidence and supports a guarded first import. Existing deployments can continue receiving complete membership updates through the signed feed or journal. The released host and signed guest remain unchanged. An enrollment identifies a person. Foundation appointments and the authority to approve them still come from the issuer.

This package supplies the byte-identical published host, a read-only issuer projection reader, a durable grant adapter and a private Unix HTTP socket. Linux with Node 22.23.2 and its built-in SQLite is the tested runtime. The host resolves the signed kernel and public content through the existing UOR resolver. The package contains no account data, appointment seeds, provisioning credentials, embedded private state or network routing configuration.

## What the Foundation deployment supplies

1. A trusted issuer projection, automatically derived from current approved membership, published on the service host or a protected read-only mount. The issuer alone writes this projection. The service reads it as the signed host's PRISM_DIRECTORY binding.
2. The durable grant state and independently retained database identity, with one local writer. Preserve any existing store. The service supplies the PRISM_OPENID transaction interface for MCP. Full OpenID signing and optional peer services are outside this package. Preserve any existing issuer service that handles them.
3. A dedicated unprivileged service user, trusted time, outbound access for the signed resolver and the existing HTTPS ingress for prism.uor.foundation. The candidate has no public TCP listener and changes no routing.

## Issuer contract

The publisher authenticates membership, scope, head and receipt before publication. The included authority journal exports the complete authoritative set from a verified checkpoint and the issuer’s externally attested appointments. The authenticated issuer process must signal each confirmed change, including revocation. Never infer appointments from a DNS signer or a browser session.

The projection directory must be canonical and absolute, owned by the trusted issuer distinct from the service user. Use mode 0750 and a dedicated group matching the service's primary group. Each regular file is single-link, issuer owned, same group, mode 0440 or 0640. Ancestors must be owned by the issuer or root with no group or other writes. Do not permit symlinks or grant the service any write access to this tree. The protected path and upstream verification are the trust boundary. Local checks verify consistency against a pinned public authority and the highest observed receipt. They cannot authenticate a forged file from a compromised issuer.

- Publish the complete prism.publisher.directory.v1 object accepted by the released readDirectory, up to 4 MiB. Store it as DIRECTORY_SHA256.json where DIRECTORY_SHA256 is the lowercase hex SHA-256 of UTF-8 JSON.stringify(document), preserving property order.
- Publish current.json (up to 16 KiB) with issuedAt and expiresAt as Unix seconds and a head object. The issuer defines validity. Write and sync the body first, then atomically replace current.json and sync its parent. Renew an unchanged head only while it remains authoritative. Do not edit files in place. A missing, expired, mismatched or regressed projection refuses private operations.
- The head has exactly the following fields.

| Field | Publisher output |
| --- | --- |
| publisher | uor://uor.foundation |
| authorityKappa | The pinned public 1.52 authority from issuer-snapshot.mjs |
| bindingHead | blake3: followed by 64 lowercase hexadecimal digits |
| revision | 64 lowercase hexadecimal digits |
| logIndex | Nonnegative safe integer |
| receipt | Exactly databaseId, sequence and digest from the trusted membership receipt. Both identifiers are 64 lowercase hexadecimal digits. Sequence is a nonnegative safe integer. |
| directorySha256 | Digest of the complete approved projection |
| grantContinuity | prior-authorizations-excluded, issued only after checking the history of all included grants |

The signed guest cannot distinguish appointment epochs for the same key. The issuer must withhold each affected key while an earlier code, session or delegation could revive authority after elevation or reappointment. Other approved members can remain active. A manually inserted continuity marker cannot establish safety. Maintain an independent current checkpoint across disasters so simultaneous rollback of publisher and grant state cannot reset the floor.

## First Foundation maintainer

If an approved roster already exists, use the complete current roster through the feed or the journal below. A missing binding, an empty directory or a failed lookup does not establish that the Foundation has never made appointments. First enrollment applies only when the publisher has independently established that the first grant is the complete roster.

1. The issuer obtains the verified active human enrollment, the approved appointment for that same public key and subject, the current authority checkpoint, its durable journal receipt and the validity interval. Check the appointment against all three namespaces in the membership model. A browser profile, release signature or DNS key alone conveys no role.
2. Run the preparer with these inputs on a private pipe. It emits an unsigned canonical statement for review. No private key or deployment credential belongs in the input. The statement contains the directory and must stay in the issuer process.
3. The issuer checks the current head, the grant history and the authorization for the appointment before attesting the exact statement. The preparer cannot authenticate the freshness of data on stdin. The importer checks the result against the pinned Foundation certificate. A human sign-in alone cannot issue a Foundation attestation.
4. Deliver the attested envelope to the first-use importer on a new protected projection root. It verifies and commits under the same writer lock as later updates. A second first-use import must fail. Resume ordinary feed delivery when the first installation has succeeded.

```sh
# Issuer review stage, with evidence on stdin and the unsigned statement on stdout
node "$RELEASE/first-appointment.mjs"

# Installation stage, with the separately authorized Foundation envelope on stdin
node "$RELEASE/import.mjs" --first-use "$PROJECTION"
```

The preparer accepts one UTF-8 JSON object of at most 12 MiB. Its output is the exact canonical UTF-8 statement, without a trailing newline. A programmatic caller can import `prepareFirstAppointment` from `first-appointment.mjs` and encode its result with `canonical` from `issuer/verifier/canonical.mjs`.

| Input field | Source |
| --- | --- |
| `enrollment` | Current result from the enrollment reader below, including the original account envelope and digest. |
| `head` | Current projection head as defined above. The preparer computes `directorySha256` and checks it if supplied. |
| `issuedAt`, `expiresAt` | Current issuer lease in Unix seconds. |
| `appointment.head`, `appointment.receipt` | Authority checkpoint and independent receipt at the same revision and log index. |
| `appointment.mandate` | Issuer mandate with `issuer`, `scope`, `canAppoint`, `revoked`, `authorityKappa` and `bindingHead`. |
| `appointment.appointments` | Complete single-entry roster with `issuer`, `subject`, `publicKey.raw`, `role`, `epoch`, `scope`, `human` and `revoked`. |
| `appointment.maintainerCount`, `appointment.grantContinuity` | Independently checked count and continuity determination at this receipt. |

Treat these as separate pipeline stages. Never pass the unsigned output directly to the importer. This path does not create an account, initialize the grant store, grant approval, sign a statement or publish to the network.

## Receive confirmed changes through a private signed feed

Use this mode when the issuer and the service are separate processes with independent storage. A colocated issuer can continue using the journal mode below. Choose a single source of updates for each projection root. Both paths preserve the same head, receipt and expiry rules.

The issuer computes the complete projection from the approved journal, checks its currency, and assigns its validity interval. The installed `attested.mjs` exports `makeStatement({head,issuedAt,expiresAt,directory})`. The result is the in-toto statement defined in `issuer/models/issuer-projection.json`. It binds the exact JSON directory bytes to the publisher, receipt and verified grant history. The issuer must attest the canonical statement through its authorized DSSE process and recheck currency before delivery. Use the four fields `payloadType`, `payloadBase64`, `signatureBase64` and `publicKeyRaw`. The verifier pins the Foundation public certificate from the 1.52 release. The package has no signer and creates no appointments. This is a candidate interface. Verify the issuer can deliver it before enabling this mode.

For each confirmed change or renewal, have the issuer process deliver one complete envelope on standard input to this command. Keep the pipe private. Never print, publish or store membership payloads in build logs.

```sh
node "$RELEASE/import.mjs" "$PROJECTION"
```

Each invocation accepts at most 12 MiB. The issuer account owns the projection root. Serialize delivery on one local filesystem. Cooperating writers use the dedicated issuer-owned mode 0600 file `.projection-writer.sqlite` for an exclusive write transaction. Keep this file in place. A failed import must be reported to the issuer and reconciled before acknowledging delivery. Invalid input does not withdraw a previously verified lease. It expires at its signed deadline. Deliver revocations immediately and stop private service if the issuer cannot guarantee currency. The first import or disaster recovery needs an independent current checkpoint. A signed snapshot by itself cannot prove that a later revocation does not exist.

## Connect the trusted issuer process

Only the issuer process imports the enrollment reader, membership journal and publication modules. Keep journal and OAuth databases separate. The service runs as a different user with read-only access to the published directory. The following integration expects deployment bindings from the issuer. The package contains no sample credentials or preassigned authority.

```js
import {openMembershipAuthority} from './issuer/verifier/authority-checkpoint.mjs';
import {createEnrollmentReader} from './issuer/verifier/authority-enrollment.mjs';
import {connectPublisher} from './publish.mjs';

const authority = await openMembershipAuthority({
  ...issuerBindings,
  readEnrollment: createEnrollmentReader({ledger})
});
const publisher = await connectPublisher({
  root: projectionPath,
  currentAuthority: () => authority,
  lease: readVerifiedLease,
  onConfirmed: subscribeToConfirmedChanges
});
```

- Supply the dedicated authority databasePath and databaseId, proof.publisherCertificate, local Prism rule evaluator call, authenticated readHead, independent readFloor, readWitness and readIssuerGrants. Supply the authenticated ledger capability described below for the enrollment reader. The sealed public certificate hash is in issuer/models/authority-root.json. Pin the database identity independently. The membership journal's initialize export is for genuinely new state only. The grant provisioner cannot initialize membership.
- readHead() supplies authorityKappa, bindingHead, revision, candidateUuid and logIndex. readFloor() supplies the independently retained databaseId, sequence and digest.
- readIssuerGrants(head, receipt) returns that head and receipt with the complete external appointments array, excluding the journal. The synchronous readWitness(head, receipt, key) returns that head and receipt, the authorized mandate, maintainerCount and appointment or null. For a null key, include issuerRosterSha256, the SHA-256 of canonical(appointments). For active keys supply grantContinuity for the specific appointment epoch. Use withheld for an unsafe key and prior-authorizations-excluded only after independent verification. External rosters and continuity changes require an advanced issuer checkpoint. The issuer must reopen the authority on a changed Foundation head. Drain the old publisher with await publisher.close() and close its authority before switching.
- readVerifiedLease(head) synchronously supplies current issuer validity as {issuedAt, expiresAt}. subscribeToConfirmedChanges(refresh) registers the callback and returns an unsubscribe function. It must await refresh() after confirmed journal changes, external roster updates and approved lease renewals before acknowledging the event. Startup performs a full catch-up. The callback takes no input data from an event. A failed refresh expires the previous pointer while retaining its head and receipt. An identical head can resume only under a new issuer lease issued after withdrawal. Retain failed events for retry. If withdrawal cannot reach durable storage or the process crashes before recording failure, isolate private routing immediately. The previous projection might otherwise remain usable until its approved expiry.
- The writer rechecks all observations under the journal transaction, rejects prior or conflicting checkpoints and publishes a complete snapshot before atomically changing the pointer. Use one authenticated issuer and one journal per projection root. Keep the head and receipt durable across restart. Cross-store commit and process failure require the issuer’s independent checkpoint and event delivery. A stored pointer does not substitute for those inputs.

## Enrollment evidence

The issuer supplies two authenticated ledger operations. The reader checks both the handle and public key indexes at the same checkpoint and verifies the account history. It repeats the current account lookup before returning. Incomplete records, changed leases and failed signature checks stop the read.

- `ledger.current(subject)` supplies the current `subject`, Foundation `head`, `checkpoint`, `accountSha256`, `human`, `active`, `issuedAt` and `expiresAt`. The times are Unix seconds. The independently verified checkpoint contains `logID`, `rootSha256` and `treeSize`. The issuer authenticates the subject status and latest accepted account digest.
- `ledger.retrieve(effect, checkpoint)` returns `status`, `bodyText` and a verified `receipt` for the requested index or entry batch. The receipt contains the matching `checkpoint`, a true `complete` flag, `requestSha256` over the canonical effect and `bodySha256` over the UTF-8 response text. The issuer verifies inclusion and completeness before issuing a receipt. A successful public HTTP response alone cannot establish either property.

The package contains no ledger endpoint credentials or authority to issue receipts. Retain the issuer’s current checkpoint independently. The service preflight below checks public availability only.

## Grant store initialization

Use this step only when the deployment has never held grants. Absence of a file or a failed lookup does not establish first use. Never provision a replacement for an existing, unavailable or lost database. Verify release integrity before invoking any module.

As the unprivileged service user, set STATE to a **new absolute path** below a canonical mode 0700 directory owned by that user. The separate command creates the directory exclusively. It refuses every existing destination, including an empty one.

```sh
node "$RELEASE/provision.mjs" --first-use "$STATE"
```

Retain database.id independently under Foundation custody. Compare it against restored state before starting. Back up the database with its matching identity and any required recovery files consistently. Preserve partial output after an interrupted provision for inspection. The service has no initialization or reset path.

## Verify and start

Set RELEASE, STATE, PROJECTION and RUN to trusted absolute paths. The release must be immutable to the service user. STATE and RUN are canonical private 0700 directories owned by the service. STATE contains grants.sqlite (schema 152) and database.id (64 lowercase hexadecimal digits plus one newline), each a single-link 0600 file. Preserve all committed grant state including any pending journal recovery. Never reset or recreate an existing grant store. A different backend requires a verified lossless adapter or conversion before use.

Before routing traffic, compare the SHA256SUMS digest with the independently delivered digest. Drain any other writer. Run the preflight from the release directory as the service user.

```sh
cd "$RELEASE"
sha256sum -c SHA256SUMS && node serve.mjs check "$STATE" "$PROJECTION"
```

The preflight uses the same startup transaction as the service. It may advance the durable issuer watermark. It cannot initialize a missing store, issue a grant or appoint an account. It makes anonymous requests through the host, which can contact the configured public resolver. It prints no response bodies. A zero exit requires all of the following.

- A current issuer snapshot, the pinned grant database and a successful transaction
- HTTP 200 and version 1.52.0 from /mcp-manifest.json
- HTTP 200 and authenticated false from the public GraphQL whoAmI query
- HTTP 200 from MCP get_workspace with stable channel, version 1.52.0, a revision and policyPinMatches true

A refused startup identifies the failing stage. A failed public probe reports its own status if available. These checks do not establish live TLS routing, human enrollment, OAuth redemption, refresh rotation or revocation. Verify those separately through the actual deployment before claiming a successful cutover.

```sh
exec node serve.mjs run "$STATE" "$PROJECTION" "$RUN/prism.sock"
```

Use a fresh socket path up to 103 bytes. The trusted ingress must preserve Host prism.uor.foundation and application headers over HTTP/1.1. Disable credential logging, private-response caching and automatic write retries. The transport caps bodies at 8 MiB, headers at 16 KiB and concurrency at 16 active requests. A timeout cannot undo a committed write.

For handover or rollback, stop new traffic, send SIGTERM and drain. Keep exactly one writer and current authority, grants and database identity. Roll back compatible code only. Never restore stale grants or permissions. No automatic deployment, activation or migration is included.
