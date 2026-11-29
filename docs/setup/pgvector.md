# PostgreSQL + pgvector setup

Use this guide with self-managed PostgreSQL, [Azure Flexible Server](azure.md),
or [Amazon RDS](aws.md). Install the plugin using the [README](../../README.md#install-in-opencode--no-clone-needed).
On self-managed PostgreSQL, install the pgvector extension files for your
PostgreSQL version before applying the schema. For remote servers, use a
reachable endpoint and verified TLS as shown below.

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
   `OCM_EMBED_URL`, `OCM_EMBED_MODEL`, and `OCM_EMBED_DIMENSIONS` set as
   described in the [embeddings guide](embeddings.md);
   embeddings can still run locally through Ollama on either cloud setup.

4. **Smoke test with non-sensitive text.** Open a session and send a prompt,
   then check `cloud_memory_status`: `provider` should be `pgvector` and `recall`
   should increase even when an empty database returns no matches. To verify
   writes, opt in to capture for the test agent, state a durable test decision,
   and confirm `saved` increases and a row appears in `public.ocm_memories`.
   See the [verification checklist](verify.md) for a cross-session check.

The adapter was tested locally with the real `pgvector` extension; these cloud
setups have not been live-tested. Azure managed identity, AWS IAM database
authentication, Azure AI Search, OpenSearch, S3 Vectors, and native Bedrock
embeddings are not implemented by this plugin.
