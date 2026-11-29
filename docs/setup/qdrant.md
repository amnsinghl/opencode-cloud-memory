# Qdrant setup

Install the plugin from the [README](../../README.md#install-in-opencode--no-clone-needed)
and choose an [embedding model](embeddings.md). The example uses 768 dimensions.

## Qdrant Cloud (hosted)

1. In the [Qdrant Cloud Console](https://cloud.qdrant.io/), open **Clusters**,
   select your cluster, and copy its **Cluster Endpoint** from the cluster
   details. Use the HTTPS REST base URL, not the console URL, Cloud Management
   API, Cluster UI path, or gRPC port `6334`. REST works on `443` (the default
   for HTTPS) or `6333`; see [Qdrant’s connection guide](https://qdrant.tech/documentation/cloud/cluster-access/).
2. In the Cluster UI, create a dedicated collection such as `opencode_memory`
   with **unnamed cosine vectors**. Set the size to your embedding dimension
   (768 for the Ollama example). If filtered queries require an index, add a
   `keyword` payload index on `scope`.
3. On the cluster’s **API Keys** page, create a [Database API key](https://qdrant.tech/documentation/cloud/authentication/),
   not a Cloud Management Key. Grant read access for recall and write access
   only if you enable capture. Restrict it to the collection where supported.
   Inject it as `OCM_QDRANT_KEY` in the OpenCode server environment; do not put
   it in project configuration or in the URL.
4. Set these variables on the OpenCode server alongside the embedding variables.
   Replace the example hostname with your copied endpoint:

   ```sh
   export OCM_PROVIDER=qdrant
   export OCM_QDRANT_URL='https://your-cluster-id.us-east-1.aws.cloud.qdrant.io'
   export OCM_QDRANT_COLLECTION=opencode_memory
   # Supply OCM_QDRANT_KEY through your server environment or secret manager.
   ```

   Supply only the base URL: the plugin adds `/collections/...` itself. If
   the cluster has client IP restrictions, allow the OpenCode server’s egress
   address. Follow the [verification checklist](verify.md).

## Local Qdrant

1. **Start Qdrant.** For a local trial with Docker:

   ```sh
   docker run --name ocm-qdrant -d -p 127.0.0.1:6333:6333 \
     -v ocm-qdrant-data:/qdrant/storage qdrant/qdrant:v1.20.2
   curl -fsS http://127.0.0.1:6333/readyz
   ```

   The example is unauthenticated and bound to loopback.

2. **Create a dedicated collection** with unnamed cosine vectors. For local
   Qdrant, run this once, changing `size` to match your embeddings if needed:

   ```sh
   curl --fail-with-body --request PUT http://127.0.0.1:6333/collections/opencode_memory \
     --header 'Content-Type: application/json' --data '{"vectors":{"size":768,"distance":"Cosine"}}'
   ```

   If filtered queries require an index, create a
   `keyword` payload index on `scope` (locally: `PUT /collections/opencode_memory/index?wait=true`
   with `{"field_name":"scope","field_schema":"keyword"}`). The plugin
   does not provision the collection or indexes.

3. **Configure the OpenCode server** alongside the embedding variables:

   ```sh
   export OCM_PROVIDER=qdrant
   export OCM_QDRANT_URL=http://127.0.0.1:6333
   export OCM_QDRANT_COLLECTION=opencode_memory
   ```

4. Follow the [verification checklist](verify.md).
