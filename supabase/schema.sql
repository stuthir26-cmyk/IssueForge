-- Enable the pgvector extension for semantic duplicate detection
CREATE EXTENSION IF NOT EXISTS vector;

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    avatar_url TEXT,
    role TEXT DEFAULT 'ENGINEER',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Issues table with pgvector embedding
CREATE TABLE IF NOT EXISTS issues (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    key TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT DEFAULT 'UNCONFIRMED', -- UNCONFIRMED, CONFIRMED, IN_PROGRESS, RESOLVED, VERIFIED, CLOSED
    priority TEXT DEFAULT 'P3_NORMAL', -- P1_BLOCKER, P2_HIGH, P3_NORMAL, P4_LOW, P5_TRIVIAL
    severity TEXT DEFAULT 'NORMAL',   -- CRITICAL, MAJOR, NORMAL, MINOR, TRIVIAL, ENHANCEMENT
    assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    reporter_id TEXT NOT NULL REFERENCES users(id),
    votes_count INT DEFAULT 0,
    embedding vector(1536),           -- pgvector 1536-dimensional embeddings
    ai_triage_summary JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for fast vector cosine similarity search
CREATE INDEX IF NOT EXISTS issues_embedding_cosine_idx 
ON issues 
USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

-- Labels table
CREATE TABLE IF NOT EXISTS labels (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT UNIQUE NOT NULL,
    color TEXT DEFAULT '#64748b',
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Issue Labels junction table
CREATE TABLE IF NOT EXISTS issue_labels (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    issue_id TEXT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
    UNIQUE(issue_id, label_id)
);

-- Issue Relations table
CREATE TABLE IF NOT EXISTS issue_relations (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    issue_id TEXT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    related_issue_id TEXT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    relation_type TEXT NOT NULL, -- DUPLICATE_OF, BLOCKS, DEPENDS_ON, CAUSED_BY, RELATED_TO
    confidence_score FLOAT DEFAULT 1.0,
    reason TEXT,
    confirmed_by_human BOOLEAN DEFAULT false,
    confirmed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(issue_id, related_issue_id, relation_type)
);

-- Votes table
CREATE TABLE IF NOT EXISTS votes (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    issue_id TEXT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(issue_id, user_id)
);

-- Saved Queries table
CREATE TABLE IF NOT EXISTS saved_queries (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT NOT NULL,
    description TEXT,
    query_json JSONB NOT NULL,
    is_preset BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Semantic search function for pgvector
CREATE OR REPLACE FUNCTION match_issues (
  query_embedding vector(1536),
  match_threshold float DEFAULT 0.75,
  match_count int DEFAULT 5,
  exclude_issue_id text DEFAULT NULL
)
RETURNS TABLE (
  id text,
  key text,
  title text,
  description text,
  status text,
  priority text,
  severity text,
  similarity float
)
LANGUAGE sql STABLE
AS $$
  SELECT
    issues.id,
    issues.key,
    issues.title,
    issues.description,
    issues.status,
    issues.priority,
    issues.severity,
    1 - (issues.embedding <=> query_embedding) AS similarity
  FROM issues
  WHERE (exclude_issue_id IS NULL OR issues.id <> exclude_issue_id)
    AND issues.status NOT IN ('CLOSED', 'VERIFIED')
    AND 1 - (issues.embedding <=> query_embedding) > match_threshold
  ORDER BY issues.embedding <=> query_embedding
  LIMIT match_count;
$$;
