import { createHash } from 'node:crypto'

export function digest(value) {
  return createHash('sha256').update(value).digest('hex')
}

export function pointID(key) {
  const h = digest(key)
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}

function safeURL(raw) {
  const url = new URL(raw)
  const local = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
      url.username || url.password || url.search || url.hash) throw new Error('Use HTTPS or loopback HTTP without URL credentials')
  return url.href.replace(/\/$/, '')
}

async function request(fetcher, url, method, body, headers, signal) {
  const result = await fetcher(url, {
    method, redirect: 'error', signal,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  if (!result.ok) throw new Error(`Memory provider HTTP ${result.status}`)
  return result.json()
}

function vector(values, size) {
  if (!Array.isArray(values) || values.length !== size || !values.every(Number.isFinite) ||
    !values.some(x => x !== 0)) throw new Error('Invalid embedding dimensions or values')
  return values
}

export function embeddingClient({ url, model, key, size, fetcher = fetch }) {
  const endpoint = safeURL(url)
  if (!model) throw new Error('OCM_EMBED_MODEL is required')
  return async (text, signal) => {
    const r = await request(fetcher, `${endpoint}/embeddings`, 'POST', { model, input: text },
      key ? { Authorization: `Bearer ${key}` } : {}, signal)
    return vector(r?.data?.[0]?.embedding, size)
  }
}

export function qdrantStore({ url, collection, key, size, fetcher = fetch }) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(collection)) throw new Error('Invalid Qdrant collection name')
  const resource = `${safeURL(url)}/collections/${collection}`
  const headers = key ? { 'api-key': key } : {}
  const send = (suffix, method, data, signal) => request(fetcher, resource + suffix, method, data, headers, signal)
  return {
    async search(scope, embedding, limit, signal) {
      const r = await send('/points/query', 'POST', {
        query: vector(embedding, size), limit, with_payload: ['text', 'scope', 'kind'],
        filter: { must: [{ key: 'scope', match: { value: scope } }] },
      }, signal)
      return r.result.points.filter(p => p.payload?.scope === scope)
        .map(p => ({ text: p.payload.text, kind: p.payload.kind, score: p.score }))
    },
    async put(record, embedding, signal) {
      await send('/points?wait=true', 'PUT', {
        points: [{ id: record.id, vector: vector(embedding, size), payload: record }],
      }, signal)
    },
  }
}

// Dedicated table, provisioned explicitly by the operator. Values are bound,
// never interpolated into SQL; even the embedding is a bound parameter.
export function pgvectorStore(pool, size) {
  const arg = v => JSON.stringify(vector(v, size))
  return {
    async search(scope, embedding, limit, signal) {
      signal?.throwIfAborted()
      const { rows } = await pool.query(`SELECT text, kind, 1 - (embedding <=> $2::vector) AS score
        FROM ocm_memories WHERE scope = $1 ORDER BY embedding <=> $2::vector LIMIT $3`,
      [scope, arg(embedding), limit])
      signal?.throwIfAborted()
      return rows
    },
    async put(record, embedding, signal) {
      signal?.throwIfAborted()
      await pool.query(`INSERT INTO ocm_memories (id, scope, text, kind, embedding)
        VALUES ($1, $2, $3, $4, $5::vector) ON CONFLICT (id) DO NOTHING`,
      [record.id, record.scope, record.text, record.kind, arg(embedding)])
    },
    close: () => pool.end(),
  }
}

export async function provision(env) {
  const size = Number(env.OCM_EMBED_DIMENSIONS)
  if (!Number.isInteger(size) || size < 1 || size > 2000) throw new Error('Set OCM_EMBED_DIMENSIONS (1–2000)')
  const embed = embeddingClient({ url: env.OCM_EMBED_URL, model: env.OCM_EMBED_MODEL, key: env.OCM_EMBED_KEY, size })
  let store
  if (env.OCM_PROVIDER === 'qdrant') {
    store = qdrantStore({ url: env.OCM_QDRANT_URL ?? 'http://127.0.0.1:6333',
      collection: env.OCM_QDRANT_COLLECTION ?? 'opencode_memory', key: env.OCM_QDRANT_KEY, size })
  } else if (env.OCM_PROVIDER === 'pgvector') {
    if (!env.OCM_PG_URL) throw new Error('OCM_PG_URL is required')
    const { Pool } = await import('pg')
    const pool = new Pool({ connectionString: env.OCM_PG_URL, max: 2,
      connectionTimeoutMillis: 2500, statement_timeout: 3500, query_timeout: 4500 })
    // pg emits errors on idle pooled connections independently of queries.
    pool.on('error', () => {})
    store = pgvectorStore(pool, size)
  } else throw new Error('Supported providers: qdrant, pgvector')
  return { store, embed, provider: env.OCM_PROVIDER, scope: env.OCM_SCOPE,
    capture: env.OCM_CAPTURE === '1', agents: (env.OCM_CAPTURE_AGENTS ?? '').split(',').map(s => s.trim()).filter(Boolean) }
}
