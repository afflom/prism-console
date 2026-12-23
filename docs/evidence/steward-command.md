# Apply a detached approval to the running workspace

Use the #35 materialized adapter with the reviewed origin model and
authenticated recovery handoff. In the operator's private configuration
import stewardControl from this branch's verifier/steward-command.mjs.
Set the stewardControl property to stewardControl(stewardKey), where
stewardKey is the independently trusted Ed25519 public x coordinate.
The adapter opens steward.sock in the owner-only workspace after recovery
and closes it at stop. This socket is separate from the Testnet proxy.

Use a private member JSON file with subject and publicKeyRaw from the
enrolled account and the complete #10 enrollment report. Run as the
workspace owner from build/dispatch-model.

```sh
umask 077
node verifier/steward-command.mjs prepare "$WORKSPACE" "$MEMBER" "$ENROLLMENT" > "$REQUEST"
```

Review the canonical bytes with the steward. The steward signs those
bytes externally and supplies an unpadded base64url signature file.

```sh
node verifier/steward-command.mjs apply "$WORKSPACE" "$MEMBER" "$ENROLLMENT" "$SIGNATURE" > "$RECEIPT"
```

The operator rereads the authenticated installation, the running gateway's
private directory and next sequence for each request. Only the current
proposal can reopen it. The client receives the verified receipt. No
private signing key or updated directory is submitted over the socket.

The #35 on-demand-member test uses this socket with disposable keys.
Invalid signature, wrong slot and replay before and after stop were
refused. The same enrolled profile retained maintainer authority.
