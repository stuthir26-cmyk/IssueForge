export type IssueStatus =
  | 'UNCONFIRMED'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'VERIFIED'
  | 'CLOSED';

export type IssuePriority =
  | 'P1_BLOCKER'
  | 'P2_HIGH'
  | 'P3_NORMAL'
  | 'P4_LOW'
  | 'P5_TRIVIAL';

export type IssueSeverity =
  | 'CRITICAL'
  | 'MAJOR'
  | 'NORMAL'
  | 'MINOR'
  | 'TRIVIAL'
  | 'ENHANCEMENT';

export type RelationType =
  | 'DUPLICATE_OF'
  | 'BLOCKS'
  | 'DEPENDS_ON'
  | 'CAUSED_BY'
  | 'RELATED_TO';

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  role: string;
  createdAt: string;
}

export interface Label {
  id: string;
  name: string;
  color: string;
  description?: string;
  createdAt?: string;
}

export interface IssueRelation {
  id: string;
  issueId: string;
  relatedIssueId: string;
  relationType: RelationType;
  confidenceScore: number; // 0.0 to 1.0
  reason?: string;
  confirmedByHuman: boolean;
  confirmedAt?: string;
  createdAt: string;
  relatedIssue?: Partial<Issue>;
}

export interface AITriageSummary {
  suggestedPriority?: IssuePriority | null;
  suggestedSeverity?: IssueSeverity | null;
  justification?: string | null;
  suggestedAssigneeId?: string | null;
  suggestedAssigneeName?: string | null;
  componentDomain?: string | null;
  duplicateCandidates: DuplicateCandidate[];
  embeddingProvider?: string;
  embeddingDimensions?: number;
  llmProvider?: string;
  llmStatus?: 'LIVE_API_CALL' | 'UNCONFIGURED' | 'ERROR';
  llmError?: string;
  queryDurationMs?: number;
}

export interface DuplicateCandidate {
  issueId: string;
  issueKey: string;
  title: string;
  similarityScore: number; // e.g. 0.9124
  rawCosineSimilarity: number;
  relationType: RelationType;
  reason: string;
  status: IssueStatus;
  priority: IssuePriority;
  matchedBy: 'PGVECTOR_COSINE_DISTANCE' | 'EXACT_VECTOR_MATH' | 'PGVECTOR_LIVE_RPC';
}

export interface Issue {
  id: string;
  key: string;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  severity: IssueSeverity;
  assigneeId?: string;
  assignee?: User;
  reporterId: string;
  reporter?: User;
  votesCount: number;
  hasVoted?: boolean;
  embedding?: number[];
  aiTriageSummary?: AITriageSummary;
  labels: Label[];
  relationsFrom?: IssueRelation[];
  relationsTo?: IssueRelation[];
  createdAt: string;
  updatedAt: string;
}

export interface GraphNode {
  id: string;
  key: string;
  title: string;
  status: IssueStatus;
  priority: IssuePriority;
  severity: IssueSeverity;
  votesCount: number;
  assigneeName?: string;
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  fx?: number | null;
  fy?: number | null;
  index?: number;
}

export interface GraphLink {
  id: string;
  source: string | GraphNode;
  target: string | GraphNode;
  relationType: RelationType;
  confidenceScore: number;
  reason?: string;
  confirmedByHuman: boolean;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface QueryRule {
  id: string;
  field: 'status' | 'priority' | 'severity' | 'assignee' | 'reporter' | 'label' | 'votes' | 'title';
  operator: 'equals' | 'not_equals' | 'contains' | 'greater_than' | 'less_than' | 'in';
  value: string;
}

export interface QueryGroup {
  id: string;
  combinator: 'AND' | 'OR';
  rules: (QueryRule | QueryGroup)[];
}

export interface SavedQuery {
  id: string;
  name: string;
  description?: string;
  queryJson: QueryGroup;
  isPreset: boolean;
  createdAt: string;
}
