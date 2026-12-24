# Ledger decisions in Prism

The target is a reusable Prism capability. The application at `uor://uor/prisms/ledger-transition` runs in the zero-egress guest. Its input is a state and an event. The guest receives no account, token, session identifier or storage credential. `uor://uor.foundation` is the publishing organization. The release process must preserve that identity while it changes the model.

## What Prism generates

The workflow in [the application replay](tests/transition-machine.mjs) uses the 1.52 model graph, compiler and execution tools. [The assembly replay](tests/ledger-bundle.mjs) checks the emitted UORC frames, including their statements and pre-authentication bytes, independently of the emitter. Application admission covers these five artifacts.

| Artifact | Responsibility |
| --- | --- |
| [Transition graph](models/ledger-transition-app.json) | Declare the accepted order of grant operations and acknowledgments. |
| [Compiled WebAssembly](models/ledger-transition-emission.json) | Evaluate transitions and the acceptance predicate locally inside the runtime. |
| [Genesis policy](models/ledger-genesis.json) | Select the replay authority from an authenticated active release. |
| [Membership policy](models/ledger-membership.json) | Bind current, promoted roles to the enrolled caller. |
| [Record contract](models/ledger-transition.json) | Select one opaque private record, its permitted fields and the operation on it. |

The [graph operation](models/ledger-transition-delta.json) creates only the application. It does not install a kernel, appoint a maintainer or connect the private record effect. The model names the interfaces. The reference readers and storage adapter in `verifier/` exercise those interfaces outside the active request path.

## Admission and activation

1. Start replay from the current release resolver’s authenticated, unredacted snapshot. Revalidate the selected activation before and after a read. Each initial reviewer needs approved bindings for the same human, key and role across the three scoped namespaces. The measured 1.52.0 snapshot has no such bindings. The synthetic successor used in tests supplies no production authority.
2. Derive subsequent membership from verified promotions. The caller-scoped query requires an authenticated account. Materialized bindings omit the public key, so the verifier checks it against the promoted operations. A later withdrawal supersedes an earlier grant. The signed-in query cannot establish the first reviewer. The runtime must keep replay independent of this query.
3. Select a private record by the session digest. Evaluate the released `oauth.session` rule on the current record within one serializable operation. A grant response may leave the runtime only after the operation commits. Never send a private record to graph validation or the public log. The storage effect must preserve the retention window across restart and partition changes.
4. Integrate these decisions into the reviewed Prism runtime layouts for replay and grant handling. A new release must carry explicit, approved genesis authority and supply the durable record effect. The model, the runtime and actual authority are distinct release inputs. Verify the live identity, workspace, authorization, redemption, rotation, revocation and restart paths after activation.

The reference tests use disposable identities and temporary storage. They demonstrate the guest decisions and the contract for durable operations. They cannot certify an installed target or a live account.
