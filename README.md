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

1. Choose a database:

   | Database | Guide | Plugin setting |
   |---|---|---|
   | Qdrant Cloud (hosted) | [Qdrant Cloud setup](docs/setup/qdrant.md#qdrant-cloud-hosted) | `OCM_PROVIDER=qdrant`, hosted HTTPS `OCM_QDRANT_URL`, and `OCM_QDRANT_KEY` |
   | Local Qdrant | [Local Qdrant setup](docs/setup/qdrant.md#local-qdrant) | `OCM_PROVIDER=qdrant` |
   | PostgreSQL + pgvector (self-managed) | [pgvector setup](docs/setup/pgvector.md) | `OCM_PROVIDER=pgvector` |
   | Azure Database for PostgreSQL Flexible Server | [Azure setup](docs/setup/azure.md) | `OCM_PROVIDER=pgvector` |
   | Amazon RDS for PostgreSQL | [AWS setup](docs/setup/aws.md) | `OCM_PROVIDER=pgvector` |

2. [Configure embeddings](docs/setup/embeddings.md). Ollama is an option on
   any of these databases; the vector dimension must match on both sides.
3. [Verify recall and optionally enable capture](docs/setup/verify.md).
   Set the environment on the **OpenCode server**, not just the client.

No manual repository clone is needed for any guide. Azure and AWS use the
existing `pgvector` adapter; the cloud configurations are documented but have
not been live-tested. These setup guides are also available on
[GitHub](https://github.com/amnsinghl/opencode-cloud-memory/tree/main/docs/setup).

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
