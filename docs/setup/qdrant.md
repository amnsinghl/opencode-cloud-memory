# Qdrant setup

Install the plugin from the [README](../../README.md#install-in-opencode--no-clone-needed)
and choose an [embedding model](embeddings.md). The example uses 768 dimensions.

1. **Start Qdrant or select an existing instance.** For a local trial with Docker:

   ```sh
   docker run --name ocm-qdrant -d -p 127.0.0.1:6333:6333 \
     -v ocm-qdrant-data:/qdrant/storage qdrant/qdrant:v1.20.2
   curl -fsS http://127.0.0.1:6333/readyz
   ```

   The example is unauthenticated and bound to loopback. For a managed or
   remote instance, use its HTTPS REST endpoint and inject `OCM_QDRANT_KEY`
   privately. For Qdrant Cloud, use the **cluster endpoint**, not the dashboard URL.

2. **Create a dedicated collection** with unnamed cosine vectors. For local
   Qdrant, run this once, changing `size` to match your embeddings if needed:

   ```sh
   curl --fail-with-body --request PUT http://127.0.0.1:6333/collections/opencode_memory \
     --header 'Content-Type: application/json' --data '{"vectors":{"size":768,"distance":"Cosine"}}'
   ```

   On managed Qdrant use the dashboard or authenticated REST API to create the
   same collection settings. If filtered queries require an index, create a
   `keyword` payload index on `scope` (locally: `PUT /collections/opencode_memory/index?wait=true`
   with `{"field_name":"scope","field_schema":"keyword"}`). The plugin
   does not provision the collection or indexes.

3. **Configure the OpenCode server** alongside the embedding variables:

   ```sh
   export OCM_PROVIDER=qdrant
   export OCM_QDRANT_URL=http://127.0.0.1:6333
   export OCM_QDRANT_COLLECTION=opencode_memory
   ```

   For remote Qdrant substitute the HTTPS cluster URL. Use a collection-limited
   credential where available; recall requires read access and optional
   capture requires upsert access.

4. Follow the [verification checklist](verify.md).
