# Embeddings setup

Storage and embeddings are independent. Qdrant and every PostgreSQL setup can
use the same local Ollama model or a trusted OpenAI-compatible endpoint.

## Local Ollama

Install [Ollama](https://ollama.com/download) and ensure its server is running
on the machine running OpenCode. Then run:

```sh
ollama pull nomic-embed-text
export OCM_EMBED_URL=http://127.0.0.1:11434/v1
export OCM_EMBED_MODEL=nomic-embed-text
export OCM_EMBED_DIMENSIONS=768
```

You can check the output dimension without printing the vector (requires `jq`):

```sh
curl -fsS http://127.0.0.1:11434/v1/embeddings \
  -H 'Content-Type: application/json' \
  -d '{"model":"nomic-embed-text","input":"test"}' | jq -e '.data[0].embedding | length == 768'
```

## Remote embeddings

Set `OCM_EMBED_URL` to the HTTPS API base (for example `https://your-provider.example/v1`),
not the full `/embeddings` URL. Set the exact model and its dimensions. If the
endpoint uses bearer auth, inject `OCM_EMBED_KEY` through the server environment
or a secret manager. Do not put keys in project files or command arguments.

The provider receives the text used to create embeddings. Use a trusted endpoint
for your data. Use one model and dimension per dedicated collection or table;
when switching models, use a fresh store or re-embed the old records separately.
