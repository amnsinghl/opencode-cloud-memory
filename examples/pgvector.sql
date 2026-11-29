CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS ocm_memories (
  id uuid PRIMARY KEY,
  scope text NOT NULL,
  text text NOT NULL,
  kind text NOT NULL,
  embedding vector(768) NOT NULL
);
CREATE INDEX IF NOT EXISTS ocm_memories_scope_idx ON ocm_memories (scope);
