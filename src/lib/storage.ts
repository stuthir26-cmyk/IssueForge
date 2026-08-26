import fs from 'fs';
import path from 'path';
import type {
  GraphData,
  GraphLink,
  GraphNode,
  Issue,
  IssuePriority,
  IssueRelation,
  IssueSeverity,
  IssueStatus,
  Label,
  SavedQuery,
  User,
} from '../types';
import { generateEmbedding } from './embeddings';
import { getPostgresPool } from './postgres';
import {
  SEED_ISSUES_RAW,
  SEED_LABELS,
  SEED_RELATIONS_RAW,
  SEED_SAVED_QUERIES,
  SEED_USERS,
} from './seed-data';

interface StoreData {
  users: User[];
  labels: Label[];
  issues: Issue[];
  relations: IssueRelation[];
  votes: { issueId: string; userId: string; createdAt: string }[];
  savedQueries: SavedQuery[];
}

const DATA_DIR = path.join(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

// In-memory fallback if fs write is constrained
let inMemoryStore: StoreData | null = null;

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {}
}

function parseEmbedding(raw: any): number[] | undefined {
  if (!raw) return undefined;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      if (raw.startsWith('[')) {
        return JSON.parse(raw);
      }
      return raw.replace(/[{}]/g, '').split(',').map(Number);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

// -----------------------------------------------------------------------------
// POSTGRES DATABASE OPERATIONS (Live Supabase)
// -----------------------------------------------------------------------------

async function getAllIssuesFromDb(currentUserId?: string): Promise<Issue[]> {
  const pool = getPostgresPool();
  if (!pool) throw new Error('No postgres pool');

  const issuesRes = await pool.query(`
    SELECT 
      i.id, i.key, i.title, i.description, i.status, i.priority, i.severity,
      i.assignee_id, i.reporter_id, i.votes_count, i.embedding::text as embedding,
      i.ai_triage_summary, i.created_at, i.updated_at,
      u_assignee.name as assignee_name, u_assignee.email as assignee_email,
      u_assignee.avatar_url as assignee_avatar, u_assignee.role as assignee_role,
      u_reporter.name as reporter_name, u_reporter.email as reporter_email,
      u_reporter.avatar_url as reporter_avatar, u_reporter.role as reporter_role
    FROM issues i
    LEFT JOIN users u_assignee ON i.assignee_id = u_assignee.id
    JOIN users u_reporter ON i.reporter_id = u_reporter.id
    ORDER BY i.created_at DESC;
  `);

  const labelsRes = await pool.query(`
    SELECT il.issue_id, l.id, l.name, l.color, l.description, l.created_at
    FROM issue_labels il
    JOIN labels l ON il.label_id = l.id;
  `);

  const relationsRes = await pool.query(`
    SELECT id, issue_id as "issueId", related_issue_id as "relatedIssueId",
           relation_type as "relationType", confidence_score as "confidenceScore",
           reason, confirmed_by_human as "confirmedByHuman",
           confirmed_at as "confirmedAt", created_at as "createdAt"
    FROM issue_relations;
  `);

  let userVotesSet = new Set<string>();
  if (currentUserId) {
    const votesRes = await pool.query(`SELECT issue_id FROM votes WHERE user_id = $1`, [currentUserId]);
    userVotesSet = new Set(votesRes.rows.map((r) => r.issue_id));
  }

  // Group labels by issue_id
  const labelsByIssue = new Map<string, Label[]>();
  for (const row of labelsRes.rows) {
    if (!labelsByIssue.has(row.issue_id)) labelsByIssue.set(row.issue_id, []);
    labelsByIssue.get(row.issue_id)!.push({
      id: row.id,
      name: row.name,
      color: row.color,
      description: row.description,
      createdAt: row.created_at?.toISOString?.() || row.created_at,
    });
  }

  const allRelations: IssueRelation[] = relationsRes.rows.map((r) => ({
    id: r.id,
    issueId: r.issueId,
    relatedIssueId: r.relatedIssueId,
    relationType: r.relationType,
    confidenceScore: r.confidenceScore,
    reason: r.reason,
    confirmedByHuman: r.confirmedByHuman,
    confirmedAt: r.confirmedAt?.toISOString?.() || r.confirmedAt,
    createdAt: r.createdAt?.toISOString?.() || r.createdAt,
  }));

  return issuesRes.rows.map((row) => {
    const labels = labelsByIssue.get(row.id) || [];
    const relationsFrom = allRelations.filter((r) => r.issueId === row.id);
    const relationsTo = allRelations.filter((r) => r.relatedIssueId === row.id);
    const assignee: User | undefined = row.assignee_id
      ? {
          id: row.assignee_id,
          name: row.assignee_name,
          email: row.assignee_email,
          avatarUrl: row.assignee_avatar,
          role: row.assignee_role,
          createdAt: '',
        }
      : undefined;

    const reporter: User = {
      id: row.reporter_id,
      name: row.reporter_name,
      email: row.reporter_email,
      avatarUrl: row.reporter_avatar,
      role: row.reporter_role,
      createdAt: '',
    };

    return {
      id: row.id,
      key: row.key,
      title: row.title,
      description: row.description,
      status: row.status as IssueStatus,
      priority: row.priority as IssuePriority,
      severity: row.severity as IssueSeverity,
      assigneeId: row.assignee_id,
      assignee,
      reporterId: row.reporter_id,
      reporter,
      votesCount: row.votes_count || 0,
      hasVoted: userVotesSet.has(row.id),
      embedding: parseEmbedding(row.embedding),
      aiTriageSummary: row.ai_triage_summary,
      labels,
      relationsFrom,
      relationsTo,
      createdAt: row.created_at?.toISOString?.() || row.created_at,
      updatedAt: row.updated_at?.toISOString?.() || row.updated_at,
    };
  });
}

// -----------------------------------------------------------------------------
// LOCAL STORE FALLBACK
// -----------------------------------------------------------------------------

export async function initializeStore(): Promise<StoreData> {
  ensureDataDir();

  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed.issues && parsed.issues.length > 0) {
        inMemoryStore = parsed;
        return parsed;
      }
    } catch (e) {
      console.warn('Error reading store file, re-initializing:', e);
    }
  }

  return await resetSeedData();
}

export async function resetSeedData(): Promise<StoreData> {
  ensureDataDir();

  const pool = getPostgresPool();
  if (pool) {
    try {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('DELETE FROM issue_relations');
        await client.query('DELETE FROM issue_labels');
        await client.query('DELETE FROM votes');
        await client.query('DELETE FROM issues');
        await client.query('DELETE FROM labels');
        await client.query('DELETE FROM users');
        await client.query('DELETE FROM saved_queries');

        for (const u of SEED_USERS) {
          await client.query(
            `INSERT INTO users (id, name, email, avatar_url, role)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (id) DO NOTHING`,
            [u.id, u.name, u.email, u.avatarUrl || null, u.role]
          );
        }

        for (const l of SEED_LABELS) {
          await client.query(
            `INSERT INTO labels (id, name, color, description)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (id) DO NOTHING`,
            [l.id, l.name, l.color, l.description || null]
          );
        }

        for (const issue of SEED_ISSUES_RAW) {
          const emb = await generateEmbedding(`${issue.title} ${issue.description}`);
          const vecStr = `[${emb.join(',')}]`;

          await client.query(
            `INSERT INTO issues (id, key, title, description, status, priority, severity, assignee_id, reporter_id, votes_count, embedding)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::vector)`,
            [
              issue.id,
              issue.key,
              issue.title,
              issue.description,
              issue.status,
              issue.priority,
              issue.severity,
              issue.assigneeId || null,
              issue.reporterId,
              issue.votesCount || 0,
              vecStr,
            ]
          );

          for (const labelId of issue.labels) {
            await client.query(
              `INSERT INTO issue_labels (issue_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
              [issue.id, labelId]
            );
          }
        }

        for (const r of SEED_RELATIONS_RAW) {
          await client.query(
            `INSERT INTO issue_relations (id, issue_id, related_issue_id, relation_type, confidence_score, reason, confirmed_by_human, confirmed_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             ON CONFLICT DO NOTHING`,
            [
              r.id,
              r.issueId,
              r.relatedIssueId,
              r.relationType,
              r.confidenceScore ?? 1.0,
              r.reason || null,
              r.confirmedByHuman ?? false,
              r.confirmedAt ? new Date(r.confirmedAt) : null,
            ]
          );
        }

        const initialVotes = [
          { issueId: 'issue_101', userId: 'user_bob' },
          { issueId: 'issue_101', userId: 'user_carol' },
          { issueId: 'issue_102', userId: 'user_alice' },
          { issueId: 'issue_102', userId: 'user_carol' },
          { issueId: 'issue_102', userId: 'user_dave' },
          { issueId: 'issue_104', userId: 'user_alice' },
          { issueId: 'issue_110', userId: 'user_bob' },
        ];
        for (const v of initialVotes) {
          await client.query(
            `INSERT INTO votes (issue_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [v.issueId, v.userId]
          );
        }

        for (const q of SEED_SAVED_QUERIES) {
          await client.query(
            `INSERT INTO saved_queries (id, name, description, query_json, is_preset)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT DO NOTHING`,
            [q.id, q.name, q.description || null, JSON.stringify(q.queryJson), q.isPreset ?? false]
          );
        }

        await client.query('COMMIT');
        console.log('Database reset seed successfully executed on live Supabase!');
      } catch (err) {
        await client.query('ROLLBACK');
        console.warn('Database reset seed transaction rolled back:', err);
      } finally {
        client.release();
      }
    } catch (e) {
      console.warn('Could not reset seed in postgres:', e);
    }
  }

  // Populate local fallback issues
  const labelMap = new Map(SEED_LABELS.map((l) => [l.id, l]));
  const userMap = new Map(SEED_USERS.map((u) => [u.id, u]));

  const issues: Issue[] = [];
  for (const raw of SEED_ISSUES_RAW) {
    const embedding = await generateEmbedding(`${raw.title} ${raw.description}`);
    const labels = raw.labels.map((lid) => labelMap.get(lid)!).filter(Boolean);
    const assignee = raw.assigneeId ? userMap.get(raw.assigneeId) : undefined;
    const reporter = userMap.get(raw.reporterId)!;

    issues.push({
      ...raw,
      embedding,
      labels,
      assignee,
      reporter,
    });
  }

  const relations: IssueRelation[] = SEED_RELATIONS_RAW.map((r) => ({ ...r }));

  const initialVotes = [
    { issueId: 'issue_101', userId: 'user_bob', createdAt: '2025-02-10T12:00:00Z' },
    { issueId: 'issue_101', userId: 'user_carol', createdAt: '2025-02-10T13:00:00Z' },
    { issueId: 'issue_102', userId: 'user_alice', createdAt: '2025-02-11T10:00:00Z' },
    { issueId: 'issue_102', userId: 'user_carol', createdAt: '2025-02-11T11:00:00Z' },
    { issueId: 'issue_102', userId: 'user_dave', createdAt: '2025-02-11T12:00:00Z' },
    { issueId: 'issue_104', userId: 'user_alice', createdAt: '2025-02-12T09:00:00Z' },
    { issueId: 'issue_110', userId: 'user_bob', createdAt: '2025-02-16T11:00:00Z' },
  ];

  const store: StoreData = {
    users: SEED_USERS,
    labels: SEED_LABELS,
    issues,
    relations,
    votes: initialVotes,
    savedQueries: SEED_SAVED_QUERIES,
  };

  inMemoryStore = store;
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch {}

  return store;
}

async function getStore(): Promise<StoreData> {
  if (inMemoryStore) return inMemoryStore;
  return await initializeStore();
}

async function saveStore(store: StoreData): Promise<void> {
  inMemoryStore = store;
  try {
    ensureDataDir();
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch {}
}

// -----------------------------------------------------------------------------
// PUBLIC ISSUE OPERATIONS
// -----------------------------------------------------------------------------

export async function getAllIssues(currentUserId?: string): Promise<Issue[]> {
  const pool = getPostgresPool();
  if (pool) {
    try {
      const issues = await getAllIssuesFromDb(currentUserId);
      if (issues.length > 0) return issues;
    } catch (e) {
      console.warn('Error querying issues from DB, falling back to store:', e);
    }
  }

  const store = await getStore();
  const userVotes = new Set(
    currentUserId
      ? store.votes.filter((v) => v.userId === currentUserId).map((v) => v.issueId)
      : []
  );

  return store.issues.map((issue) => {
    const relationsFrom = store.relations.filter((r) => r.issueId === issue.id);
    const relationsTo = store.relations.filter((r) => r.relatedIssueId === issue.id);

    return {
      ...issue,
      hasVoted: userVotes.has(issue.id),
      relationsFrom,
      relationsTo,
    };
  });
}

export async function getIssueById(idOrKey: string, currentUserId?: string): Promise<Issue | null> {
  const all = await getAllIssues(currentUserId);
  return all.find((i) => i.id === idOrKey || i.key.toUpperCase() === idOrKey.toUpperCase()) || null;
}

export async function createIssue(data: {
  title: string;
  description: string;
  status?: IssueStatus;
  priority?: IssuePriority;
  severity?: IssueSeverity;
  assigneeId?: string;
  reporterId: string;
  labelIds?: string[];
  aiTriageSummary?: any;
  relations?: Array<{
    relatedIssueId: string;
    relationType: any;
    confidenceScore?: number;
    reason?: string;
    confirmedByHuman?: boolean;
  }>;
}): Promise<Issue> {
  const pool = getPostgresPool();
  const embedding = await generateEmbedding(`${data.title} ${data.description}`);
  const vecStr = `[${embedding.join(',')}]`;

  if (pool) {
    try {
      // Find max key number in DB
      const keyRes = await pool.query(`SELECT key FROM issues`);
      const maxNum = keyRes.rows.reduce((max, r) => {
        const num = parseInt(String(r.key).replace(/\D/g, ''), 10);
        return isNaN(num) ? max : Math.max(max, num);
      }, 100);

      const nextKey = `BUG-${maxNum + 1}`;
      const nextId = `issue_${maxNum + 1}`;

      await pool.query(
        `INSERT INTO issues (id, key, title, description, status, priority, severity, assignee_id, reporter_id, votes_count, embedding, ai_triage_summary)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10::vector, $11::jsonb)`,
        [
          nextId,
          nextKey,
          data.title,
          data.description,
          data.status || 'UNCONFIRMED',
          data.priority || 'P3_NORMAL',
          data.severity || 'NORMAL',
          data.assigneeId || null,
          data.reporterId,
          vecStr,
          data.aiTriageSummary ? JSON.stringify(data.aiTriageSummary) : null,
        ]
      );

      if (data.labelIds && data.labelIds.length > 0) {
        for (const lid of data.labelIds) {
          await pool.query(
            `INSERT INTO issue_labels (issue_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [nextId, lid]
          );
        }
      }

      if (data.relations && data.relations.length > 0) {
        for (const rel of data.relations) {
          const relId = `rel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          await pool.query(
            `INSERT INTO issue_relations (id, issue_id, related_issue_id, relation_type, confidence_score, reason, confirmed_by_human, confirmed_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             ON CONFLICT DO NOTHING`,
            [
              relId,
              nextId,
              rel.relatedIssueId,
              rel.relationType,
              rel.confidenceScore ?? 1.0,
              rel.reason || null,
              rel.confirmedByHuman ?? true,
              new Date(),
            ]
          );
        }
      }

      const created = await getIssueById(nextId);
      if (created) return created;
    } catch (e) {
      console.warn('Error inserting issue to DB, falling back to local:', e);
    }
  }

  // Fallback to local store
  const store = await getStore();
  const maxNum = store.issues.reduce((max, i) => {
    const num = parseInt(i.key.replace(/\D/g, ''), 10);
    return isNaN(num) ? max : Math.max(max, num);
  }, 100);
  const nextKey = `BUG-${maxNum + 1}`;
  const nextId = `issue_${maxNum + 1}`;

  const labelMap = new Map(store.labels.map((l) => [l.id, l]));
  const userMap = new Map(store.users.map((u) => [u.id, u]));

  const labels = (data.labelIds || []).map((lid) => labelMap.get(lid)!).filter(Boolean);
  const assignee = data.assigneeId ? userMap.get(data.assigneeId) : undefined;
  const reporter = userMap.get(data.reporterId) || store.users[0];

  const newIssue: Issue = {
    id: nextId,
    key: nextKey,
    title: data.title,
    description: data.description,
    status: data.status || 'UNCONFIRMED',
    priority: data.priority || 'P3_NORMAL',
    severity: data.severity || 'NORMAL',
    assigneeId: data.assigneeId,
    assignee,
    reporterId: reporter.id,
    reporter,
    votesCount: 0,
    embedding,
    aiTriageSummary: data.aiTriageSummary,
    labels,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  store.issues.unshift(newIssue);

  if (data.relations && data.relations.length > 0) {
    for (const rel of data.relations) {
      const relId = `rel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      store.relations.push({
        id: relId,
        issueId: nextId,
        relatedIssueId: rel.relatedIssueId,
        relationType: rel.relationType,
        confidenceScore: rel.confidenceScore ?? 1.0,
        reason: rel.reason,
        confirmedByHuman: rel.confirmedByHuman ?? true,
        confirmedAt: rel.confirmedByHuman ? new Date().toISOString() : undefined,
        createdAt: new Date().toISOString(),
      });
    }
  }

  await saveStore(store);
  return newIssue;
}

export async function updateIssue(
  id: string,
  updates: Partial<Pick<Issue, 'status' | 'priority' | 'severity' | 'assigneeId' | 'title' | 'description'>>
): Promise<Issue | null> {
  const pool = getPostgresPool();
  if (pool) {
    try {
      let embVec: string | null = null;
      if (updates.title || updates.description) {
        const current = await getIssueById(id);
        const combined = `${updates.title || current?.title || ''} ${updates.description || current?.description || ''}`;
        const emb = await generateEmbedding(combined);
        embVec = `[${emb.join(',')}]`;
      }

      await pool.query(
        `UPDATE issues SET
          status = COALESCE($1, status),
          priority = COALESCE($2, priority),
          severity = COALESCE($3, severity),
          assignee_id = CASE WHEN $4::text IS NOT NULL THEN $4 ELSE assignee_id END,
          title = COALESCE($5, title),
          description = COALESCE($6, description),
          embedding = CASE WHEN $7::text IS NOT NULL THEN $7::vector ELSE embedding END,
          updated_at = NOW()
         WHERE id = $8 OR key = $8`,
        [
          updates.status || null,
          updates.priority || null,
          updates.severity || null,
          updates.assigneeId === undefined ? null : updates.assigneeId,
          updates.title || null,
          updates.description || null,
          embVec,
          id,
        ]
      );

      const updated = await getIssueById(id);
      if (updated) return updated;
    } catch (e) {
      console.warn('Error updating issue in DB, falling back to local:', e);
    }
  }

  // Local fallback
  const store = await getStore();
  const index = store.issues.findIndex((i) => i.id === id || i.key === id);
  if (index === -1) return null;

  const current = store.issues[index];
  const userMap = new Map(store.users.map((u) => [u.id, u]));

  let updatedEmbedding = current.embedding;
  if (
    (updates.title && updates.title !== current.title) ||
    (updates.description && updates.description !== current.description)
  ) {
    updatedEmbedding = await generateEmbedding(
      `${updates.title || current.title} ${updates.description || current.description}`
    );
  }

  const assignee =
    updates.assigneeId !== undefined
      ? updates.assigneeId
        ? userMap.get(updates.assigneeId)
        : undefined
      : current.assignee;

  const updatedIssue: Issue = {
    ...current,
    ...updates,
    embedding: updatedEmbedding,
    assignee,
    updatedAt: new Date().toISOString(),
  };

  store.issues[index] = updatedIssue;
  await saveStore(store);
  return updatedIssue;
}

export async function deleteIssue(id: string): Promise<boolean> {
  const pool = getPostgresPool();
  if (pool) {
    try {
      const res = await pool.query('DELETE FROM issues WHERE id = $1 OR key = $1', [id]);
      return (res.rowCount ?? 0) > 0;
    } catch (e) {
      console.warn('Error deleting issue in DB:', e);
    }
  }

  const store = await getStore();
  const len = store.issues.length;
  store.issues = store.issues.filter((i) => i.id !== id && i.key !== id);
  store.relations = store.relations.filter((r) => r.issueId !== id && r.relatedIssueId !== id);
  store.votes = store.votes.filter((v) => v.issueId !== id);
  await saveStore(store);
  return store.issues.length < len;
}

// -----------------------------------------------------------------------------
// RELATION OPERATIONS
// -----------------------------------------------------------------------------

export async function getAllRelations(): Promise<IssueRelation[]> {
  const pool = getPostgresPool();
  if (pool) {
    try {
      const res = await pool.query(`
        SELECT id, issue_id as "issueId", related_issue_id as "relatedIssueId",
               relation_type as "relationType", confidence_score as "confidenceScore",
               reason, confirmed_by_human as "confirmedByHuman",
               confirmed_at as "confirmedAt", created_at as "createdAt"
        FROM issue_relations;
      `);
      return res.rows.map((r) => ({
        id: r.id,
        issueId: r.issueId,
        relatedIssueId: r.relatedIssueId,
        relationType: r.relationType,
        confidenceScore: r.confidenceScore,
        reason: r.reason,
        confirmedByHuman: r.confirmedByHuman,
        confirmedAt: r.confirmedAt?.toISOString?.() || r.confirmedAt,
        createdAt: r.createdAt?.toISOString?.() || r.createdAt,
      }));
    } catch (e) {
      console.warn('Error getting relations from DB:', e);
    }
  }

  const store = await getStore();
  return store.relations;
}

export async function createRelation(data: {
  issueId: string;
  relatedIssueId: string;
  relationType: any;
  confidenceScore?: number;
  reason?: string;
  confirmedByHuman?: boolean;
}): Promise<IssueRelation> {
  const pool = getPostgresPool();
  const relId = `rel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  if (pool) {
    try {
      const res = await pool.query(
        `INSERT INTO issue_relations (id, issue_id, related_issue_id, relation_type, confidence_score, reason, confirmed_by_human, confirmed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (issue_id, related_issue_id, relation_type)
         DO UPDATE SET
           confidence_score = EXCLUDED.confidence_score,
           reason = EXCLUDED.reason,
           confirmed_by_human = EXCLUDED.confirmed_by_human,
           confirmed_at = EXCLUDED.confirmed_at
         RETURNING id, issue_id as "issueId", related_issue_id as "relatedIssueId", relation_type as "relationType", confidence_score as "confidenceScore", reason, confirmed_by_human as "confirmedByHuman", confirmed_at as "confirmedAt", created_at as "createdAt"`,
        [
          relId,
          data.issueId,
          data.relatedIssueId,
          data.relationType,
          data.confidenceScore ?? 1.0,
          data.reason || null,
          data.confirmedByHuman ?? true,
          data.confirmedByHuman ? new Date() : null,
        ]
      );
      return res.rows[0];
    } catch (e) {
      console.warn('Error creating relation in DB:', e);
    }
  }

  const store = await getStore();
  const existing = store.relations.find(
    (r) =>
      (r.issueId === data.issueId && r.relatedIssueId === data.relatedIssueId) ||
      (r.issueId === data.relatedIssueId && r.relatedIssueId === data.issueId)
  );

  if (existing) {
    existing.relationType = data.relationType;
    existing.confidenceScore = data.confidenceScore ?? existing.confidenceScore;
    existing.reason = data.reason ?? existing.reason;
    if (data.confirmedByHuman) {
      existing.confirmedByHuman = true;
      existing.confirmedAt = new Date().toISOString();
    }
    await saveStore(store);
    return existing;
  }

  const newRel: IssueRelation = {
    id: relId,
    issueId: data.issueId,
    relatedIssueId: data.relatedIssueId,
    relationType: data.relationType,
    confidenceScore: data.confidenceScore ?? 1.0,
    reason: data.reason,
    confirmedByHuman: data.confirmedByHuman ?? true,
    confirmedAt: data.confirmedByHuman ? new Date().toISOString() : undefined,
    createdAt: new Date().toISOString(),
  };

  store.relations.push(newRel);
  await saveStore(store);
  return newRel;
}

export async function confirmRelation(relationId: string): Promise<IssueRelation | null> {
  const pool = getPostgresPool();
  if (pool) {
    try {
      const res = await pool.query(
        `UPDATE issue_relations
         SET confirmed_by_human = true, confirmed_at = NOW()
         WHERE id = $1
         RETURNING id, issue_id as "issueId", related_issue_id as "relatedIssueId", relation_type as "relationType", confidence_score as "confidenceScore", reason, confirmed_by_human as "confirmedByHuman", confirmed_at as "confirmedAt", created_at as "createdAt"`,
        [relationId]
      );
      if (res.rows.length > 0) return res.rows[0];
    } catch (e) {
      console.warn('Error confirming relation in DB:', e);
    }
  }

  const store = await getStore();
  const rel = store.relations.find((r) => r.id === relationId);
  if (!rel) return null;

  rel.confirmedByHuman = true;
  rel.confirmedAt = new Date().toISOString();
  await saveStore(store);
  return rel;
}

export async function deleteRelation(relationId: string): Promise<boolean> {
  const pool = getPostgresPool();
  if (pool) {
    try {
      const res = await pool.query(`DELETE FROM issue_relations WHERE id = $1`, [relationId]);
      return (res.rowCount ?? 0) > 0;
    } catch (e) {
      console.warn('Error deleting relation in DB:', e);
    }
  }

  const store = await getStore();
  const len = store.relations.length;
  store.relations = store.relations.filter((r) => r.id !== relationId);
  await saveStore(store);
  return store.relations.length < len;
}

// -----------------------------------------------------------------------------
// VOTING OPERATIONS
// -----------------------------------------------------------------------------

export async function toggleVote(
  issueId: string,
  userId: string
): Promise<{ hasVoted: boolean; votesCount: number }> {
  const pool = getPostgresPool();
  if (pool) {
    try {
      const existingVote = await pool.query(
        `SELECT id FROM votes WHERE issue_id = $1 AND user_id = $2`,
        [issueId, userId]
      );

      let hasVoted = false;
      if (existingVote.rows.length > 0) {
        // Remove vote
        await pool.query(`DELETE FROM votes WHERE issue_id = $1 AND user_id = $2`, [issueId, userId]);
        await pool.query(`UPDATE issues SET votes_count = GREATEST(0, votes_count - 1) WHERE id = $1`, [issueId]);
        hasVoted = false;
      } else {
        // Add vote
        await pool.query(`INSERT INTO votes (issue_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [issueId, userId]);
        await pool.query(`UPDATE issues SET votes_count = votes_count + 1 WHERE id = $1`, [issueId]);
        hasVoted = true;
      }

      const issueRes = await pool.query(`SELECT votes_count FROM issues WHERE id = $1`, [issueId]);
      const votesCount = issueRes.rows[0]?.votes_count ?? 0;
      return { hasVoted, votesCount };
    } catch (e) {
      console.warn('Error toggling vote in DB:', e);
    }
  }

  const store = await getStore();
  const issue = store.issues.find((i) => i.id === issueId);
  if (!issue) throw new Error('Issue not found');

  const voteIndex = store.votes.findIndex((v) => v.issueId === issueId && v.userId === userId);
  let hasVoted = false;

  if (voteIndex > -1) {
    store.votes.splice(voteIndex, 1);
    issue.votesCount = Math.max(0, issue.votesCount - 1);
    hasVoted = false;
  } else {
    store.votes.push({
      issueId,
      userId,
      createdAt: new Date().toISOString(),
    });
    issue.votesCount += 1;
    hasVoted = true;
  }

  await saveStore(store);
  return { hasVoted, votesCount: issue.votesCount };
}

// -----------------------------------------------------------------------------
// GRAPH DATA
// -----------------------------------------------------------------------------

export async function getGraphData(): Promise<GraphData> {
  const issues = await getAllIssues();
  const relations = await getAllRelations();

  const nodes: GraphNode[] = issues.map((i) => ({
    id: i.id,
    key: i.key,
    title: i.title,
    status: i.status,
    priority: i.priority,
    severity: i.severity,
    votesCount: i.votesCount,
    assigneeName: i.assignee?.name,
  }));

  const nodeSet = new Set(nodes.map((n) => n.id));
  const links: GraphLink[] = relations
    .filter((r) => nodeSet.has(r.issueId) && nodeSet.has(r.relatedIssueId))
    .map((r) => ({
      id: r.id,
      source: r.issueId,
      target: r.relatedIssueId,
      relationType: r.relationType,
      confidenceScore: r.confidenceScore,
      reason: r.reason,
      confirmedByHuman: r.confirmedByHuman,
    }));

  return { nodes, links };
}

// -----------------------------------------------------------------------------
// USERS & LABELS & QUERIES
// -----------------------------------------------------------------------------

export async function getUsers(): Promise<User[]> {
  const pool = getPostgresPool();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT id, name, email, avatar_url as "avatarUrl", role, created_at as "createdAt" FROM users ORDER BY name ASC;`
      );
      if (res.rows.length > 0) return res.rows;
    } catch (e) {
      console.warn('Error querying users from DB:', e);
    }
  }

  const store = await getStore();
  return store.users;
}

export async function getLabels(): Promise<Label[]> {
  const pool = getPostgresPool();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT id, name, color, description, created_at as "createdAt" FROM labels ORDER BY name ASC;`
      );
      if (res.rows.length > 0) return res.rows;
    } catch (e) {
      console.warn('Error querying labels from DB:', e);
    }
  }

  const store = await getStore();
  return store.labels;
}

export async function getSavedQueries(): Promise<SavedQuery[]> {
  const pool = getPostgresPool();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT id, name, description, query_json as "queryJson", is_preset as "isPreset", created_at as "createdAt" FROM saved_queries ORDER BY created_at ASC;`
      );
      if (res.rows.length > 0) return res.rows;
    } catch (e) {
      console.warn('Error querying saved queries from DB:', e);
    }
  }

  const store = await getStore();
  return store.savedQueries;
}

export async function saveSavedQuery(data: Omit<SavedQuery, 'id' | 'createdAt'>): Promise<SavedQuery> {
  const pool = getPostgresPool();
  const queryId = `view_${Date.now()}`;

  if (pool) {
    try {
      const res = await pool.query(
        `INSERT INTO saved_queries (id, name, description, query_json, is_preset)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, description, query_json as "queryJson", is_preset as "isPreset", created_at as "createdAt"`,
        [queryId, data.name, data.description || null, JSON.stringify(data.queryJson), data.isPreset ?? false]
      );
      return res.rows[0];
    } catch (e) {
      console.warn('Error saving query in DB:', e);
    }
  }

  const store = await getStore();
  const query: SavedQuery = {
    ...data,
    id: queryId,
    createdAt: new Date().toISOString(),
  };
  store.savedQueries.push(query);
  await saveStore(store);
  return query;
}
