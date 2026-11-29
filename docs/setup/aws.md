# Amazon RDS for PostgreSQL

This uses the plugin's `pgvector` adapter, not OpenSearch or S3 Vectors.

1. Create or select an RDS for **PostgreSQL** instance on an [engine version
   that includes pgvector](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html).
   If the parameter group restricts extensions, allow `vector`. The SQL in
   the next step enables it in the target database.
2. Use the instance endpoint from **Connectivity & security** as `DB_HOST`.
   Prefer private connectivity and allow inbound TCP 5432 from the OpenCode
   server's security group or a narrowly scoped client CIDR, not the internet.
3. Download the applicable [Amazon RDS CA bundle](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.SSL.html)
   on the machine running the OpenCode server. Use verified TLS and the DNS
   endpoint, not an IP address.
4. Follow [pgvector setup](pgvector.md) to create the database and runtime role,
   apply the schema, and set `OCM_PG_URL`. This guide uses a password-authenticated
   role; automatic IAM database token acquisition and refresh are not included.
5. Configure [embeddings](embeddings.md) and [verify recall](verify.md).

This path has not been live-tested against AWS.
