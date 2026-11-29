# Verify recall and capture

1. Install with `opencode plugin add opencode-cloud-memory` and confirm it is
   listed by `opencode plugin list`.
2. Set `OCM_PROVIDER` and the storage and embedding variables on the **OpenCode
   server process**. If an existing background server did not inherit them,
   configure its launch environment, or test in a terminal with `opencode --standalone`
   using the environment you just set. Passing variables only to a client
   attached to an already-running server does not configure that server.
3. Send a non-sensitive prompt in a regular (not child) session and ask the
   agent to call `cloud_memory_status`. Confirm the expected `provider` and
   an increasing `recall` counter. An empty store may have successful recall
   without injecting any notes. If `failed` increases, check connectivity,
   credentials, TLS, embedding output dimensions, and schema/collection setup.
4. **Optional write test:** set `OCM_CAPTURE=1` and `OCM_CAPTURE_AGENTS=build`
   on the server (use your actual agent ID). In a regular session, state a
   concrete non-sensitive project decision and wait for the successful turn
   to become idle. Check that `saved` increases. In a new session in the same
   project, ask about that decision and check that `injected` increases.

Capture is off by default. When enabled it can send a filtered text excerpt to
the session's model for extraction, which may incur model charges. Use
`<no-memory>` to opt the current session out of automatic recall and capture.
