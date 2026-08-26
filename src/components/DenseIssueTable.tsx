'use client';

import React, { useState } from 'react';
import {
  ChevronUp,
  ChevronDown,
  ArrowUpDown,
  Flame,
  AlertTriangle,
  Check,
  User as UserIcon,
  Tag,
  Clock,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import {
  Issue,
  IssuePriority,
  IssueSeverity,
  IssueStatus,
  User,
} from '@/types';
import {
  PRIORITY_CONFIG,
  SEVERITY_CONFIG,
  STATUS_CONFIG,
} from '@/lib/constants';

interface DenseIssueTableProps {
  issues: Issue[];
  users: User[];
  currentUser: User | null;
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  onOpenIssue: (issue: Issue) => void;
  onUpdateIssue: (
    id: string,
    updates: Partial<Pick<Issue, 'status' | 'priority' | 'severity' | 'assigneeId'>>
  ) => Promise<void>;
  onToggleVote: (issueId: string) => Promise<void>;
  sortField: 'votes' | 'key' | 'priority' | 'updated';
  sortOrder: 'asc' | 'desc';
  onSortChange: (field: 'votes' | 'key' | 'priority' | 'updated') => void;
}

export const DenseIssueTable: React.FC<DenseIssueTableProps> = ({
  issues,
  users,
  currentUser,
  selectedIndex,
  onSelectIndex,
  onOpenIssue,
  onUpdateIssue,
  onToggleVote,
  sortField,
  sortOrder,
  onSortChange,
}) => {
  const [editingCell, setEditingCell] = useState<{ id: string; field: string } | null>(null);

  const formatRelativeTime = (isoDate: string) => {
    const date = new Date(isoDate);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffDays > 0) return `${diffDays}d ago`;
    if (diffHours > 0) return `${diffHours}h ago`;
    return 'Just now';
  };

  const handleStatusChange = async (issueId: string, newStatus: IssueStatus) => {
    setEditingCell(null);
    await onUpdateIssue(issueId, { status: newStatus });
  };

  const handlePriorityChange = async (issueId: string, newPriority: IssuePriority) => {
    setEditingCell(null);
    await onUpdateIssue(issueId, { priority: newPriority });
  };

  const handleAssigneeChange = async (issueId: string, newAssigneeId: string) => {
    setEditingCell(null);
    await onUpdateIssue(issueId, { assigneeId: newAssigneeId || undefined });
  };

  return (
    <div className="w-full overflow-x-auto border border-slate-800 rounded-lg bg-slate-950/60 shadow-xl">
      <table className="w-full text-left border-collapse text-xs">
        {/* Table Header */}
        <thead>
          <tr className="border-b border-slate-800 bg-slate-900/90 text-slate-400 font-mono select-none uppercase tracking-wider text-[11px]">
            <th
              onClick={() => onSortChange('key')}
              className="py-2.5 px-3 cursor-pointer hover:text-slate-200 transition-colors w-24"
            >
              <div className="flex items-center gap-1">
                <span>ID</span>
                {sortField === 'key' && (
                  <span>{sortOrder === 'asc' ? '▲' : '▼'}</span>
                )}
              </div>
            </th>

            <th className="py-2.5 px-2 w-28">Severity</th>

            <th
              onClick={() => onSortChange('priority')}
              className="py-2.5 px-2 cursor-pointer hover:text-slate-200 transition-colors w-32"
            >
              <div className="flex items-center gap-1">
                <span>Priority</span>
                {sortField === 'priority' && (
                  <span>{sortOrder === 'asc' ? '▲' : '▼'}</span>
                )}
              </div>
            </th>

            <th className="py-2.5 px-2 w-32">Status</th>

            <th className="py-2.5 px-3 min-w-[320px]">Title &amp; Tags</th>

            <th className="py-2.5 px-2 w-36">Assignee</th>

            <th className="py-2.5 px-2 w-28 hidden md:table-cell">Reporter</th>

            <th
              onClick={() => onSortChange('votes')}
              className="py-2.5 px-3 cursor-pointer hover:text-slate-200 transition-colors w-24 text-center"
            >
              <div className="flex items-center justify-center gap-1">
                <span>Votes</span>
                {sortField === 'votes' && (
                  <span className="text-amber-400">{sortOrder === 'asc' ? '▲' : '▼'}</span>
                )}
              </div>
            </th>

            <th
              onClick={() => onSortChange('updated')}
              className="py-2.5 px-3 cursor-pointer hover:text-slate-200 transition-colors w-24 text-right hidden sm:table-cell"
            >
              <div className="flex items-center justify-end gap-1">
                <span>Updated</span>
                {sortField === 'updated' && (
                  <span>{sortOrder === 'asc' ? '▲' : '▼'}</span>
                )}
              </div>
            </th>
          </tr>
        </thead>

        {/* Table Body */}
        <tbody className="divide-y divide-slate-800/60 font-sans">
          {issues.length === 0 ? (
            <tr>
              <td colSpan={9} className="py-12 text-center text-slate-500 font-mono">
                No issues found matching the query. Try changing search filters or reset demo data.
              </td>
            </tr>
          ) : (
            issues.map((issue, index) => {
              const isSelected = index === selectedIndex;
              const statusCfg = STATUS_CONFIG[issue.status];
              const priorityCfg = PRIORITY_CONFIG[issue.priority];
              const severityCfg = SEVERITY_CONFIG[issue.severity];
              const hasAiDuplicates =
                issue.aiTriageSummary?.duplicateCandidates &&
                issue.aiTriageSummary.duplicateCandidates.length > 0;
              const hasConfirmedRelations =
                (issue.relationsFrom && issue.relationsFrom.length > 0) ||
                (issue.relationsTo && issue.relationsTo.length > 0);

              return (
                <tr
                  key={issue.id}
                  onClick={() => onSelectIndex(index)}
                  onDoubleClick={() => onOpenIssue(issue)}
                  className={`dense-table-row cursor-pointer select-none group ${
                    isSelected ? 'selected' : ''
                  }`}
                >
                  {/* ID */}
                  <td className="py-1.5 px-3 font-mono font-bold text-slate-300 group-hover:text-sky-400 transition-colors">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sky-400">{issue.key}</span>
                      {hasAiDuplicates && (
                        <span
                          title="AI Detected Semantic Duplicate"
                          className="inline-flex text-amber-400 animate-pulse"
                        >
                          <Flame className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Severity */}
                  <td className="py-1.5 px-2">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-mono ${severityCfg.bg} ${severityCfg.text} border ${severityCfg.border}`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: severityCfg.iconColor }}
                      />
                      {severityCfg.label}
                    </span>
                  </td>

                  {/* Priority (Optimistic Inline Select) */}
                  <td className="py-1.5 px-2" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={issue.priority}
                      onChange={(e) =>
                        handlePriorityChange(issue.id, e.target.value as IssuePriority)
                      }
                      aria-label={`Priority for ${issue.key}`}
                      className={`text-[11px] font-mono px-2 py-0.5 rounded border focus:outline-none focus:ring-1 focus:ring-sky-400 cursor-pointer ${priorityCfg.bg} ${priorityCfg.text} ${priorityCfg.border}`}
                    >
                      <option value="P1_BLOCKER">P1 · Blocker</option>
                      <option value="P2_HIGH">P2 · High</option>
                      <option value="P3_NORMAL">P3 · Normal</option>
                      <option value="P4_LOW">P4 · Low</option>
                      <option value="P5_TRIVIAL">P5 · Trivial</option>
                    </select>
                  </td>

                  {/* Status (Optimistic Inline Select) */}
                  <td className="py-1.5 px-2" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={issue.status}
                      onChange={(e) =>
                        handleStatusChange(issue.id, e.target.value as IssueStatus)
                      }
                      aria-label={`Status for ${issue.key}`}
                      className={`text-[11px] font-mono font-medium px-2 py-0.5 rounded border focus:outline-none focus:ring-1 focus:ring-sky-400 cursor-pointer ${statusCfg.bg} ${statusCfg.text} ${statusCfg.border}`}
                    >
                      <option value="UNCONFIRMED">UNCONFIRMED</option>
                      <option value="CONFIRMED">CONFIRMED</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="RESOLVED">RESOLVED</option>
                      <option value="VERIFIED">VERIFIED</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  </td>

                  {/* Title & Tags */}
                  <td className="py-1.5 px-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        onClick={() => onOpenIssue(issue)}
                        className="font-medium text-slate-200 hover:text-sky-300 hover:underline cursor-pointer transition-colors"
                      >
                        {issue.title}
                      </span>

                      {/* Labels */}
                      {issue.labels?.map((label) => (
                        <span
                          key={label.id}
                          className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-slate-800/80 text-slate-300 border border-slate-700/60"
                          style={{ borderColor: `${label.color}60` }}
                        >
                          {label.name}
                        </span>
                      ))}

                      {hasConfirmedRelations && (
                        <span className="text-[10px] font-mono px-1 rounded bg-slate-800 text-sky-400 border border-sky-800/50">
                          linked
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Assignee (Inline Optimistic Select) */}
                  <td className="py-1.5 px-2" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={issue.assigneeId || ''}
                      onChange={(e) => handleAssigneeChange(issue.id, e.target.value)}
                      aria-label={`Assignee for ${issue.key}`}
                      className="text-[11px] bg-slate-900 border border-slate-700/60 text-slate-300 rounded px-1.5 py-0.5 focus:outline-none focus:border-sky-500 cursor-pointer w-full max-w-[130px] truncate"
                    >
                      <option value="">(Unassigned)</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* Reporter */}
                  <td className="py-1.5 px-2 text-slate-400 font-mono text-[11px] hidden md:table-cell truncate max-w-[100px]">
                    {issue.reporter?.name.split(' ')[0] || 'Unknown'}
                  </td>

                  {/* Votes Button & Counter */}
                  <td className="py-1.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onToggleVote(issue.id)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-xs transition-all ${
                        issue.hasVoted
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 font-bold shadow-sm shadow-amber-500/20 scale-105'
                          : 'bg-slate-900 text-slate-400 hover:text-amber-400 hover:bg-slate-800 border border-slate-800'
                      }`}
                      title={issue.hasVoted ? 'Remove upvote' : 'Upvote this issue (Press v)'}
                    >
                      <ChevronUp className={`w-3.5 h-3.5 ${issue.hasVoted ? 'text-amber-400' : ''}`} />
                      <span>{issue.votesCount}</span>
                    </button>
                  </td>

                  {/* Updated */}
                  <td className="py-1.5 px-3 text-right font-mono text-slate-500 text-[11px] hidden sm:table-cell">
                    {formatRelativeTime(issue.updatedAt)}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
};
