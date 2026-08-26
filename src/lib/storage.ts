import fs from 'fs';
import path from 'path';
import {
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
} from '@/types';
import { generateEmbedding } from './embeddings';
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
  } catch {
    // Ignore error in edge runtime if any
  }
}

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

  // Populate issues with labels and embeddings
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

  const relations: IssueRelation[] = SEED_RELATIONS_RAW.map((r) => ({
    ...r,
  }));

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
  } catch (e) {
    console.warn('Could not write store file:', e);
  }

  return store;
}

async function getStore(): Promise<StoreData> {
  if (inMemoryStore) {
    return inMemoryStore;
  }
  return await initializeStore();
}

async function saveStore(store: StoreData): Promise<void> {
  inMemoryStore = store;
  try {
    ensureDataDir();
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (e) {
    console.warn('Error persisting store:', e);
  }
}

// ISSUE OPERATIONS
export async function getAllIssues(currentUserId?: string): Promise<Issue[]> {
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
  const store = await getStore();
  const issue = store.issues.find((i) => i.id === idOrKey || i.key.toUpperCase() === idOrKey.toUpperCase());
  if (!issue) return null;

  const relationsFrom = store.relations.filter((r) => r.issueId === issue.id);
  const relationsTo = store.relations.filter((r) => r.relatedIssueId === issue.id);
  const hasVoted = currentUserId
    ? store.votes.some((v) => v.issueId === issue.id && v.userId === currentUserId)
    : false;

  return {
    ...issue,
    hasVoted,
    relationsFrom,
    relationsTo,
  };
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
  const store = await getStore();

  // Generate next BUG key
  const maxNum = store.issues.reduce((max, i) => {
    const num = parseInt(i.key.replace(/\D/g, ''), 10);
    return isNaN(num) ? max : Math.max(max, num);
  }, 100);
  const nextKey = `BUG-${maxNum + 1}`;
  const nextId = `issue_${maxNum + 1}`;

  const embedding = await generateEmbedding(`${data.title} ${data.description}`);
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

  // Add relations if specified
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
  const store = await getStore();
  const index = store.issues.findIndex((i) => i.id === id);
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
  const store = await getStore();
  const len = store.issues.length;
  store.issues = store.issues.filter((i) => i.id !== id);
  store.relations = store.relations.filter((r) => r.issueId !== id && r.relatedIssueId !== id);
  store.votes = store.votes.filter((v) => v.issueId !== id);
  await saveStore(store);
  return store.issues.length < len;
}

// RELATION OPERATIONS
export async function getAllRelations(): Promise<IssueRelation[]> {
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
  const store = await getStore();

  // Check if relation already exists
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
    id: `rel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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
  const store = await getStore();
  const rel = store.relations.find((r) => r.id === relationId);
  if (!rel) return null;

  rel.confirmedByHuman = true;
  rel.confirmedAt = new Date().toISOString();
  await saveStore(store);
  return rel;
}

export async function deleteRelation(relationId: string): Promise<boolean> {
  const store = await getStore();
  const len = store.relations.length;
  store.relations = store.relations.filter((r) => r.id !== relationId);
  await saveStore(store);
  return store.relations.length < len;
}

// VOTING OPERATIONS
export async function toggleVote(
  issueId: string,
  userId: string
): Promise<{ hasVoted: boolean; votesCount: number }> {
  const store = await getStore();
  const issue = store.issues.find((i) => i.id === issueId);
  if (!issue) throw new Error('Issue not found');

  const voteIndex = store.votes.findIndex((v) => v.issueId === issueId && v.userId === userId);
  let hasVoted = false;

  if (voteIndex > -1) {
    // Remove vote
    store.votes.splice(voteIndex, 1);
    issue.votesCount = Math.max(0, issue.votesCount - 1);
    hasVoted = false;
  } else {
    // Add vote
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

// GRAPH DATA
export async function getGraphData(): Promise<GraphData> {
  const store = await getStore();
  const nodes: GraphNode[] = store.issues.map((i) => ({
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
  const links: GraphLink[] = store.relations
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

// USERS & LABELS & QUERIES
export async function getUsers(): Promise<User[]> {
  const store = await getStore();
  return store.users;
}

export async function getLabels(): Promise<Label[]> {
  const store = await getStore();
  return store.labels;
}

export async function getSavedQueries(): Promise<SavedQuery[]> {
  const store = await getStore();
  return store.savedQueries;
}

export async function saveSavedQuery(data: Omit<SavedQuery, 'id' | 'createdAt'>): Promise<SavedQuery> {
  const store = await getStore();
  const query: SavedQuery = {
    ...data,
    id: `view_${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  store.savedQueries.push(query);
  await saveStore(store);
  return query;
}
