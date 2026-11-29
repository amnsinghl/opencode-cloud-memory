import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { pgvectorStore, qdrantStore, embeddingClient } from '../src/providers.js'
import { setupMemory, sanitize } from '../src/lifecycle.js'

async function contract(store, after) {
  const record = { id: randomUUID(), scope: 'alpha', text: 'Use stable checkpoint identifiers.', kind: 'decision' }
  try {
    await store.put(record, [1, 0, 0])
    await store.put(record, [1, 0, 0])
    assert.deepEqual(await store.search('alpha', [1, 0, 0], 5), [{ text: record.text, kind: record.kind, score: 1 }])
    assert.deepEqual(await store.search('beta', [1, 0, 0], 5), [])
  } finally { await after() }
}

test('pgvector runs ranked SQL and idempotent writes against the real extension (PGlite)', async () => {
  const db = new PGlite({ extensions: { vector } })
  const schema = await readFile(new URL('../examples/pgvector.sql', import.meta.url), 'utf8')
  await db.exec(schema.replace('vector(768)', 'vector(3)'))
  await contract(pgvectorStore(db, 3), () => db.close())
})

test('Qdrant live vector query and scope isolation', { skip: !process.env.TEST_QDRANT_URL }, async () => {
  const address = process.env.TEST_QDRANT_URL
  const collection = `ocm_test_${randomUUID().replaceAll('-', '')}`
  const endpoint = `${address}/collections/${collection}`
  const created = await fetch(endpoint, { method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ vectors: { size: 3, distance: 'Cosine' } }) })
  assert.ok(created.ok)
  await contract(qdrantStore({ url: address, collection, size: 3 }), async () => {
    assert.ok((await fetch(endpoint, { method: 'DELETE' })).ok)
  })
})

test('embedding endpoint blocks HTTP remotes and checks dimensions', async () => {
  assert.throws(() => embeddingClient({ url: 'http://example.test', model: 'test', size: 3 }), /HTTPS/)
  const embed = embeddingClient({ url: 'http://127.0.0.1:8000/v1', model: 'test', size: 3,
    fetcher: async (_, request) => {
      assert.equal(request.redirect, 'error')
      return Response.json({ data: [{ embedding: [1] }] })
    } })
  await assert.rejects(embed('test'), /dimensions/)
})

test('hook lifecycle: bounded recall, successful capture, retry, privacy and shutdown', async () => {
  const hooks = {}, cache = new Map(), writes = []
  let queries = 0, extracts = 0, closed = false
  const ctx = {
    location: { project: { id: 'fake' } },
    session: {
      hook: async (name, fn) => { hooks[name] = fn },
      get: async ({ sessionID }) => ({ agent: 'build', parentID: sessionID === 'child' ? 'root' : undefined }),
      context: async () => [
        { type: 'user', id: 'u1', text: 'Verified storage write behavior.' },
        { type: 'assistant', agent: 'build', content: [{ type: 'text', text: 'Verified durable writes.' },
          { type: 'reasoning', text: 'PRIVATE_REASON' }, { type: 'tool', text: 'PRIVATE_TOOL' }] },
      ],
    },
    storage: { get: async k => cache.get(k), set: async (k, v) => cache.set(k, v), remove: async k => cache.delete(k) },
    experimental: { generate: { text: async ({ prompt }) => {
      extracts++
      assert.doesNotMatch(prompt, /PRIVATE_REASON|PRIVATE_TOOL/)
      return { text: '[{"kind":"finding","text":"Durable writes were verified by the test."}]' }
    } } },
    tool: { transform: async fn => fn({ add() {} }) },
  }
  const close = await setupMemory(ctx, { capture: true, agents: ['build'], embed: async () => [1],
    store: { search: async () => { queries++; return [{ score: .9, text: 'Relevant prior context.' }] },
      put: async record => { writes.push(record.id); if (writes.length === 1) throw Error('temporary') },
      close: async () => { closed = true } } })
  const prompt = { sessionID: 'root', messageID: 'u1', prompt: { text: 'Recall storage behavior' } }
  await hooks.prompt(prompt)
  for (let i = 0; i < 2; i++) {
    const event = { sessionID: 'root', messages: [{ role: 'user', metadata: prompt.metadata }], system: [] }
    await hooks.context(event)
    assert.match(event.system[0].text, /Relevant prior context/)
  }
  assert.equal(queries, 1)
  const idle = sessionID => hooks['experimental.idle']({ sessionID, background: [] })
  await idle('child'); await idle('root'); await idle('root'); await idle('root')
  assert.equal(extracts, 1)
  assert.equal(writes.length, 2)
  assert.equal(writes[0], writes[1])
  await hooks.prompt({ ...prompt, prompt: { text: '<no-memory> Separate private turn' } })
  await idle('root')
  assert.equal(extracts, 1)
  assert.equal(queries, 1)
  await close()
  assert.ok(closed)
})

test('privacy masking handles nested and unclosed blocks', () => {
  assert.equal(sanitize('left <private>outer<private>inner</private>end</private> right'), 'left  right')
  assert.equal(sanitize('left <private>secret'), 'left')
  assert.equal(sanitize('token=abc'), '[redacted]')
})
