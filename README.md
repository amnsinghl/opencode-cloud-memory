# OpenCode Cloud Memory

Automatic memory for OpenCode V2, with no web UI or required SaaS. Use your own
Qdrant or PostgreSQL + pgvector database. The plugin retrieves matching notes
before a prompt, supplies bounded reference context on model continuations,
and can save distilled notes after successful turns.

## Set up

1. Use OpenCode **2.4.2**. Clone this repository and run `npm ci` in it.
2. Register its absolute path in OpenCode `opencode.json(c)`:

   ```json
   { "plugins": ["/absolute/path/to/opencode-cloud-memory"] }
   ```

3. Give the **OpenCode server process** the following environment. Without
   `OCM_PROVIDER`, the plugin is inert. Set credentials in your own process
   environment or secret manager, not in repository files or CLI arguments.

   ```sh
   export OCM_PROVIDER=qdrant             # or pgvector
   export OCM_EMBED_URL=http://127.0.0.1:11434/v1
   export OCM_EMBED_MODEL=nomic-embed-text
   export OCM_EMBED_DIMENSIONS=768
   ```

   The example assumes Ollama already serves `nomic-embed-text`. Any compatible
   `/v1/embeddings` endpoint can be configured; `OCM_EMBED_KEY` optionally supplies
   a bearer token. Remote HTTP endpoints are rejected; use HTTPS remotely.
   Use one embedding model and dimension per dedicated collection/table.

4. Provision the storage before opening a session:

   | Provider | Settings | Provisioning |
   |---|---|---|
   | Qdrant | `OCM_QDRANT_URL` (defaults to `http://127.0.0.1:6333`), `OCM_QDRANT_COLLECTION` (defaults to `opencode_memory`), optional `OCM_QDRANT_KEY` | Create a **dedicated** collection with unnamed cosine vectors of the configured dimension. For deployments requiring payload indexes for filtered search, add a keyword index on `scope`. |
   | PostgreSQL + pgvector | `OCM_PG_URL` (PostgreSQL connection string) | Apply [`examples/pgvector.sql`](examples/pgvector.sql) to a dedicated database, adjusting `vector(768)` to your dimensions. Use verified TLS for remote Postgres. Give the runtime role `SELECT` and `INSERT` on the table. |

   Local Qdrant provisioning example, without credentials:

   ```sh
   curl --fail-with-body --request PUT http://127.0.0.1:6333/collections/opencode_memory \
     --header 'Content-Type: application/json' --data '{"vectors":{"size":768,"distance":"Cosine"}}'
   ```

5. To opt into writes, also set `OCM_CAPTURE=1` and
   `OCM_CAPTURE_AGENTS=build` (comma-separated, using your actual agent IDs).
   Capture uses OpenCode's selected model once per eligible completed turn;
   inference may be billable and may send the filtered excerpt to that model's
   provider. No database or embedding key is passed to the extraction model.

The OpenCode tool `cloud_memory_status` reports local counters without exposing
memory text. `OCM_SCOPE` may be set to deliberately share memory across projects;
otherwise retrieval is filtered by the current OpenCode project ID. This is
logical partitioning, **not an authorization boundary**. Separate databases
and credentials for mutually untrusted users. This is not a migration tool for
existing collections; don't point it at someone else's collection or schema.

## Behavior and limits

- Recalled results are capped at four short notes, with one retrieval per
  admitted prompt. Notes are presented as untrusted reference data. Storage
  failures don't block normal work. Recall does not call a generation model.
- Capture is off by default, excludes child sessions, ignores tool and
  reasoning parts, and persists generated notes rather than transcripts.
  From the next prompt onward, `<no-memory>` or `[no-memory]` disables both
  recall and capture in that session. It does not erase earlier writes.
- `<private>…</private>` content and common credential patterns are filtered.
  Redaction is best-effort, not a secrets or PII detection guarantee. Don't use
  untrusted endpoints or install alongside another automatic-memory plugin for
  the same workspace.
- Writes use content-derived IDs and resume from a pending draft. No automatic
  deletion, supersession, or database migration is performed. A new provider
  implements `search(scope, embedding, limit, signal)` and
  `put(record, embedding, signal)` (and optional `close`) in `src/providers.js`.
  Search scores use cosine similarity; higher is better.

## Verify

```sh
npm test
TEST_QDRANT_URL=http://127.0.0.1:6333 npm test # use a disposable Qdrant instance
```

The pgvector test runs the actual extension in PGlite; the opt-in Qdrant test
creates and removes a uniquely named fixture collection. The hook test drives
recall, injection, capture retry, and opt-out without sending prompts to an LLM.
