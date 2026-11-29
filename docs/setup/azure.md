# Azure Database for PostgreSQL Flexible Server

This uses the plugin's `pgvector` adapter, not Azure AI Search.

1. Create or select an Azure Database for PostgreSQL **Flexible Server**. In
   **Server parameters**, add `vector` to `azure.extensions` without removing
   existing entries. This only allowlists the extension; the SQL in the next
   step enables it in the target database. See [Microsoft's pgvector guide](https://learn.microsoft.com/en-us/azure/postgresql/extensions/how-to-use-pgvector).
2. Make the server reachable on TCP 5432 from the OpenCode server. Prefer
   private connectivity; if using public access, restrict the firewall to the
   required client IP addresses. Use the Azure-provided DNS hostname as
   `DB_HOST`, typically `<server>.postgres.database.azure.com`.
3. Download the appropriate CA certificates from the [Azure TLS guide](https://learn.microsoft.com/en-us/azure/postgresql/security/security-tls)
   and make the CA file readable by the OpenCode server. Use verified TLS.
4. Follow [pgvector setup](pgvector.md) to create the database and runtime role,
   apply the schema, and set `OCM_PG_URL`. This guide uses a password-authenticated
   role; automatic Microsoft Entra token acquisition and refresh are not included.
5. Configure [embeddings](embeddings.md) and [verify recall](verify.md).

This path has not been live-tested against Azure.
