import type { Issue } from '../types';

export interface ParsedSearchFilters {
  status?: string[];
  priority?: string[];
  severity?: string[];
  assignee?: string[];
  reporter?: string[];
  label?: string[];
  minVotes?: number;
  freeText?: string;
  hasDuplicates?: boolean;
}

export const SEARCH_AUTOCOMPLETE_OPTIONS = [
  { prefix: 'status:', values: ['open', 'unconfirmed', 'confirmed', 'in_progress', 'resolved', 'verified', 'closed'], description: 'Filter by bug lifecycle status' },
  { prefix: 'priority:', values: ['blocker', 'high', 'normal', 'low', 'p1', 'p2', 'p3', 'p4', 'p5'], description: 'Filter by priority level' },
  { prefix: 'severity:', values: ['critical', 'major', 'normal', 'minor', 'trivial', 'enhancement'], description: 'Filter by bug severity' },
  { prefix: 'assignee:', values: ['me', 'alice', 'bob', 'carol', 'dave', 'unassigned'], description: 'Filter by assignee' },
  { prefix: 'label:', values: ['regression', 'auth', 'profile', 'payment', 'performance', 'ui', 'database'], description: 'Filter by issue label/tag' },
  { prefix: 'votes:', values: ['>5', '>10', '>20'], description: 'Filter by minimum crowd votes' },
];

export function parseSearchQuery(query: string, currentUserId?: string): ParsedSearchFilters {
  const filters: ParsedSearchFilters = {};
  if (!query || !query.trim()) return filters;

  const tokens = query.trim().split(/\s+/);
  const freeTextTokens: string[] = [];

  for (const token of tokens) {
    const colonIdx = token.indexOf(':');
    if (colonIdx === -1) {
      freeTextTokens.push(token);
      continue;
    }

    const key = token.slice(0, colonIdx).toLowerCase();
    const val = token.slice(colonIdx + 1).toLowerCase();

    if (!val) continue;

    switch (key) {
      case 'status':
        if (!filters.status) filters.status = [];
        if (val === 'open') {
          filters.status.push('UNCONFIRMED', 'CONFIRMED', 'IN_PROGRESS');
        } else {
          filters.status.push(val.toUpperCase());
        }
        break;

      case 'priority':
        if (!filters.priority) filters.priority = [];
        if (val === 'blocker' || val === 'p1') filters.priority.push('P1_BLOCKER');
        else if (val === 'high' || val === 'p2') filters.priority.push('P2_HIGH');
        else if (val === 'normal' || val === 'p3') filters.priority.push('P3_NORMAL');
        else if (val === 'low' || val === 'p4') filters.priority.push('P4_LOW');
        else if (val === 'trivial' || val === 'p5') filters.priority.push('P5_TRIVIAL');
        else filters.priority.push(val.toUpperCase());
        break;

      case 'severity':
        if (!filters.severity) filters.severity = [];
        filters.severity.push(val.toUpperCase());
        break;

      case 'assignee':
        if (!filters.assignee) filters.assignee = [];
        if (val === 'me' && currentUserId) {
          filters.assignee.push(currentUserId.toLowerCase());
        } else {
          filters.assignee.push(val);
        }
        break;

      case 'label':
        if (!filters.label) filters.label = [];
        filters.label.push(val);
        break;

      case 'votes':
        if (val.startsWith('>')) {
          filters.minVotes = parseInt(val.slice(1), 10) || 0;
        } else {
          filters.minVotes = parseInt(val, 10) || 0;
        }
        break;

      default:
        freeTextTokens.push(token);
    }
  }

  if (freeTextTokens.length > 0) {
    filters.freeText = freeTextTokens.join(' ').toLowerCase();
  }

  return filters;
}

export function filterIssues(issues: Issue[], filters: ParsedSearchFilters): Issue[] {
  return issues.filter((issue) => {
    // Status filter
    if (filters.status && filters.status.length > 0) {
      const match = filters.status.some((s) => issue.status === s || issue.status.includes(s));
      if (!match) return false;
    }

    // Priority filter
    if (filters.priority && filters.priority.length > 0) {
      const match = filters.priority.some((p) => issue.priority === p || issue.priority.includes(p));
      if (!match) return false;
    }

    // Severity filter
    if (filters.severity && filters.severity.length > 0) {
      const match = filters.severity.some((s) => issue.severity === s || issue.severity.includes(s));
      if (!match) return false;
    }

    // Assignee filter
    if (filters.assignee && filters.assignee.length > 0) {
      if (filters.assignee.includes('unassigned')) {
        if (issue.assigneeId) return false;
      } else {
        const assigneeMatch = filters.assignee.some(
          (a) =>
            issue.assigneeId?.toLowerCase() === a ||
            issue.assignee?.name.toLowerCase().includes(a) ||
            issue.assignee?.email.toLowerCase().includes(a)
        );
        if (!assigneeMatch) return false;
      }
    }

    // Label filter
    if (filters.label && filters.label.length > 0) {
      const issueLabels = issue.labels.map((l) => l.name.toLowerCase());
      const labelMatch = filters.label.some((reqLabel) => issueLabels.includes(reqLabel));
      if (!labelMatch) return false;
    }

    // Minimum votes filter
    if (filters.minVotes !== undefined) {
      if (issue.votesCount < filters.minVotes) return false;
    }

    // Free text filter
    if (filters.freeText) {
      const query = filters.freeText;
      const inKey = issue.key.toLowerCase().includes(query);
      const inTitle = issue.title.toLowerCase().includes(query);
      const inDesc = issue.description.toLowerCase().includes(query);
      const inAssignee = issue.assignee?.name.toLowerCase().includes(query) ?? false;
      const inReporter = issue.reporter?.name.toLowerCase().includes(query) ?? false;
      const inLabels = issue.labels.some((l) => l.name.toLowerCase().includes(query));

      if (!inKey && !inTitle && !inDesc && !inAssignee && !inReporter && !inLabels) {
        return false;
      }
    }

    return true;
  });
}
