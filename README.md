# OpenCode Cloud Memory

Automatic memory for OpenCode V2, with no web UI or required SaaS. Use your own
Qdrant or PostgreSQL + pgvector database. The plugin retrieves matching notes
before a prompt, supplies bounded reference context on model continuations,
and can save distilled notes after successful turns.

## Features

| Feature | What you get |
|---|---|
| **Automatic recall** | Searches saved notes by meaning once per admitted prompt. No manual tool call or generation-model request is needed for recall. |
| **Bounded context** | Injects up to four relevant notes as untrusted reference material and reuses the result across tool continuations. |
| **Cross-session learning** | With capture enabled, extracts up to three short decisions, preferences, procedures, or findings after an eligible successful turn. The extraction uses the session's selected model. |
| **Bring your own storage** | Qdrant or PostgreSQL + pgvector. Azure Flexible Server and Amazon RDS are configuration targets for pgvector, not separately tested integrations. |
| **Bring your own embeddings** | An OpenAI-compatible embeddings endpoint, including local Ollama. Storage and embeddings are configured separately. |
| **Project scope** | Uses the OpenCode project ID by default. Set `OCM_SCOPE` to intentionally share notes across projects. Scope is a search filter, not an authorization boundary. |
| **Capture controls** | Writes are off by default. When enabled, only allowlisted agents can capture, child sessions are excluded, and reasoning and tool results are not included in the extraction input. |
| **Session opt-out** | `<no-memory>` or `[no-memory]` disables automatic recall and capture for the session, without deleting prior notes. `<private>` blocks and common credential patterns are filtered on a best-effort basis. |
| **Retry and deduplication** | Content-derived IDs prevent duplicate records on retry. A pending draft can resume after a failed write without re-extracting its notes. |
| **Fails open** | Database or embedding failures do not block ordinary OpenCode work. `cloud_memory_status` reports local counters without dumping stored notes. |

**Example:** In one session, record the decision to use Ruff for Python linting
with capture enabled. In a later session in the same project, ask how to lint
Python. The plugin can surface that decision before the model answers, without
you restating it or reopening the old chat.

This plugin does not include a web UI, a user-profile engine, hybrid keyword
search, automatic consolidation or supersession, or native Azure AI Search,
AWS OpenSearch, or S3 Vectors adapters.

## Install in OpenCode — no clone needed

Use OpenCode **2.4.2**. Install the [published npm package](https://www.npmjs.com/package/opencode-cloud-memory) with OpenCode's
[plugin manager](https://opencode.ai/docs/plugins#manage):

```sh
opencode plugin add opencode-cloud-memory
```

Use `opencode-cloud-memory@0.1.0` to pin this npm version. The original scoped
release remains available as `@amansinghal/opencode-cloud-memory@0.1.0`.
Install only one copy because both names load the same plugin ID.

Alternatively, install a pinned revision directly from GitHub:

```sh
opencode plugin add 'github:amnsinghl/opencode-cloud-memory#89dcad6af546e4e13ca8b6692f3efeb30773d8dc'
```

OpenCode installs the selected package and its dependencies and adds it to your
user configuration. No manual checkout or `npm ci` is needed.
For project-only installation, add the package to the `plugins` array in the
project's `opencode.json` or `opencode.jsonc` instead:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-cloud-memory@0.1.0"]
}
```

Installation does not enable storage by itself. Configure the database and
embedding endpoint below before expecting automatic recall or capture.

## Set up storage and embeddings

1. Give the **OpenCode server process** the following environment. Without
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

2. Provision the storage before opening a session:

   | Provider | Settings | Provisioning |
   |---|---|---|
   | Qdrant | `OCM_QDRANT_URL` (defaults to `http://127.0.0.1:6333`), `OCM_QDRANT_COLLECTION` (defaults to `opencode_memory`), optional `OCM_QDRANT_KEY` | Create a **dedicated** collection with unnamed cosine vectors of the configured dimension. For deployments requiring payload indexes for filtered search, add a keyword index on `scope`. |
   | PostgreSQL + pgvector | `OCM_PG_URL` (PostgreSQL connection string) | Apply [`examples/pgvector.sql`](examples/pgvector.sql) to a dedicated database, adjusting `vector(768)` to your dimensions. See [managed PostgreSQL setup](#managed-postgresql-on-azure-or-aws) for TLS and permissions. |

   Local Qdrant provisioning example, without credentials:

   ```sh
   curl --fail-with-body --request PUT http://127.0.0.1:6333/collections/opencode_memory \
     --header 'Content-Type: application/json' --data '{"vectors":{"size":768,"distance":"Cosine"}}'
   ```

3. To opt into writes, also set `OCM_CAPTURE=1` and
   `OCM_CAPTURE_AGENTS=build` (comma-separated, using your actual agent IDs).
   Capture uses OpenCode's selected model once per eligible completed turn;
   inference may be billable and may send the filtered excerpt to that model's
   provider. No database or embedding key is passed to the extraction model.

Run `opencode plugin list` to check that the plugin is installed. In an
OpenCode session, ask it to call `cloud_memory_status` to check that the
configured backend is active and whether recall requests are succeeding.

The OpenCode tool `cloud_memory_status` reports local counters without exposing
memory text. `OCM_SCOPE` may be set to deliberately share memory across projects;
otherwise retrieval is filtered by the current OpenCode project ID. This is
logical partitioning, **not an authorization boundary**. Separate databases
and credentials for mutually untrusted users. This is not a migration tool for
existing collections; don't point it at someone else's collection or schema.

## Managed PostgreSQL on Azure or AWS

Both clouds use `OCM_PROVIDER=pgvector`. Choose the route below, then follow
the shared setup. No cloud-specific plugin or SDK is needed for this route.

| Cloud | Database preparation |
|---|---|
| **Azure** | Create or use an [Azure Database for PostgreSQL Flexible Server](https://learn.microsoft.com/en-us/azure/postgresql/extensions/how-to-use-pgvector). In **Server parameters**, add `vector` to `azure.extensions` without removing existing entries. Use the server's PostgreSQL hostname and configure a private route or a narrowly scoped firewall rule for the OpenCode host. Use the CA trust chain in the [Azure TLS guide](https://learn.microsoft.com/en-us/azure/postgresql/security/security-tls). |
| **AWS** | Create or use [Amazon RDS for PostgreSQL](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html) on an engine version that provides `pgvector`. If the parameter group restricts extensions, allow `vector`. Use the RDS instance endpoint and permit TCP 5432 from the OpenCode host or its security group, preferably over private connectivity. Use the applicable [Amazon RDS CA bundle](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.SSL.html). |

1. **Initialize the database.** Create a dedicated database such as
   `opencode_memory`. Download just the schema, not the repository:

   ```sh
   curl -fsSLo pgvector.sql https://raw.githubusercontent.com/amnsinghl/opencode-cloud-memory/89dcad6af546e4e13ca8b6692f3efeb30773d8dc/examples/pgvector.sql
   ```

   Review the downloaded SQL, then apply it using a provisioning
   account authorized to install the `vector` extension and create tables.
   Replace the host, user, and CA file below; `psql -W` prompts for the password.
   If your embedding model doesn't return 768 dimensions, adjust `vector(768)`
   in `pgvector.sql` before applying it.

   ```sh
   PGSSLMODE=verify-full PGSSLROOTCERT=/path/to/cloud-ca.pem \
     psql -h DB_HOST -p 5432 -U DB_SETUP_USER -d opencode_memory -W \
     -v ON_ERROR_STOP=1 -f pgvector.sql
   ```

2. **Grant only runtime access.** Create a separate password-authenticated login
   role, for example `ocm_runtime`, through your database admin tooling. Then
   grant it access to the default schema and the memory table. The plugin
   doesn't need extension, DDL, update, or delete privileges.

   ```sql
   GRANT CONNECT ON DATABASE opencode_memory TO ocm_runtime;
   GRANT USAGE ON SCHEMA public TO ocm_runtime;
   GRANT SELECT, INSERT ON public.ocm_memories TO ocm_runtime;
   ```

3. **Configure the OpenCode server.** Set `OCM_PROVIDER=pgvector` and inject
   `OCM_PG_URL` through your secret manager or process environment. The URL has
   this shape (placeholders only; percent-encode the password and any reserved
   URL characters in the CA path):

   ```text
   postgresql://ocm_runtime:PERCENT_ENCODED_PASSWORD@DB_HOST:5432/opencode_memory?sslmode=verify-full&sslrootcert=%2Fpath%2Fto%2Fcloud-ca.pem
   ```

   Use the provider's DNS hostname, not an IP address, for hostname verification.
   The CA file and database must be reachable **from the OpenCode server**. Keep
   `OCM_EMBED_URL`, `OCM_EMBED_MODEL`, and `OCM_EMBED_DIMENSIONS` set as above;
   embeddings can still run locally through Ollama on either cloud setup.

4. **Smoke test with non-sensitive text.** Open a session and send a prompt,
   then check `cloud_memory_status`: `provider` should be `pgvector` and `recall`
   should increase even when an empty database returns no matches. To verify
   writes, opt in to capture for the test agent, state a durable test decision,
   and confirm `saved` increases and a row appears in `public.ocm_memories`.

The adapter was tested locally with the real `pgvector` extension; these cloud
setups have not been live-tested. Azure managed identity, AWS IAM database
authentication, Azure AI Search, OpenSearch, S3 Vectors, and native Bedrock
embeddings are not implemented by this plugin.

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
