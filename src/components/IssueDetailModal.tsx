'use client';

import React, { useState } from 'react';
import {
  X,
  Flame,
  GitBranch,
  ChevronUp,
  User as UserIcon,
  Clock,
  CheckCircle2,
  ExternalLink,
  Plus,
  Trash2,
  Sparkles,
} from 'lucide-react';
import {
  Issue,
  IssuePriority,
  IssueSeverity,
  IssueStatus,
  RelationType,
  User,
} from '@/types';
import {
  PRIORITY_CONFIG,
  RELATION_CONFIG,
  SEVERITY_CONFIG,
  STATUS_CONFIG,
} from '@/lib/constants';

interface IssueDetailModalProps {
  issue: Issue | null;
  isOpen: boolean;
  onClose: () => void;
  users: User[];
  allIssues: Issue[];
  onUpdateIssue: (
    id: string,
    updates: Partial<Pick<Issue, 'status' | 'priority' | 'severity' | 'assigneeId'>>
  ) => Promise<void>;
  onToggleVote: (issueId: string) => Promise<void>;
  onAddRelation: (data: {
    issueId: string;
    relatedIssueId: string;
    relationType: RelationType;
    reason?: string;
  }) => Promise<void>;
  onConfirmRelation: (relationId: string) => Promise<void>;
  onDeleteRelation: (relationId: string) => Promise<void>;
}

export const IssueDetailModal: React.FC<IssueDetailModalProps> = ({
  issue,
  isOpen,
  onClose,
  users,
  allIssues,
  onUpdateIssue,
  onToggleVote,
  onAddRelation,
  onConfirmRelation,
  onDeleteRelation,
}) => {
  const [newRelType, setNewRelType] = useState<RelationType>('DUPLICATE_OF');
  const [newRelTargetId, setNewRelTargetId] = useState<string>('');
  const [newRelReason, setNewRelReason] = useState<string>('');
  const [isAddingRel, setIsAddingRel] = useState(false);

  if (!isOpen || !issue) return null;

  const priorityCfg = PRIORITY_CONFIG[issue.priority];
  const statusCfg = STATUS_CONFIG[issue.status];
  const severityCfg = SEVERITY_CONFIG[issue.severity];

  const handleCreateNewRelation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRelTargetId) return;

    await onAddRelation({
      issueId: issue.id,
      relatedIssueId: newRelTargetId,
      relationType: newRelType,
      reason: newRelReason || 'Manually linked relationship',
    });

    setNewRelTargetId('');
    setNewRelReason('');
    setIsAddingRel(false);
  };

  const otherIssues = allIssues.filter((i) => i.id !== issue.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-slate-900 border border-slate-700/80 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-800 bg-slate-950/80">
          <div className="flex items-center gap-3">
            <span className="text-base font-mono font-bold text-sky-400">{issue.key}</span>

            <select
              value={issue.status}
              onChange={(e) => onUpdateIssue(issue.id, { status: e.target.value as IssueStatus })}
              aria-label="Status"
              className={`text-xs font-mono px-2 py-0.5 rounded border ${statusCfg.bg} ${statusCfg.text} ${statusCfg.border} focus:outline-none cursor-pointer`}
            >
              <option value="UNCONFIRMED">UNCONFIRMED</option>
              <option value="CONFIRMED">CONFIRMED</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="VERIFIED">VERIFIED</option>
              <option value="CLOSED">CLOSED</option>
            </select>

            <select
              value={issue.priority}
              onChange={(e) =>
                onUpdateIssue(issue.id, { priority: e.target.value as IssuePriority })
              }
              aria-label="Priority"
              className={`text-xs font-mono px-2 py-0.5 rounded border ${priorityCfg.bg} ${priorityCfg.text} ${priorityCfg.border} focus:outline-none cursor-pointer`}
            >
              <option value="P1_BLOCKER">P1 · Blocker</option>
              <option value="P2_HIGH">P2 · High</option>
              <option value="P3_NORMAL">P3 · Normal</option>
              <option value="P4_LOW">P4 · Low</option>
              <option value="P5_TRIVIAL">P5 · Trivial</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            {/* Upvote Button */}
            <button
              onClick={() => onToggleVote(issue.id)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                issue.hasVoted
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-sm'
                  : 'bg-slate-800 text-slate-300 hover:text-amber-400 border border-slate-700'
              }`}
            >
              <ChevronUp className={`w-4 h-4 ${issue.hasVoted ? 'text-amber-400' : ''}`} />
              <span>{issue.votesCount} Upvotes</span>
            </button>

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* Title & Metadata Row */}
          <div>
            <h1 className="text-lg font-bold text-slate-100">{issue.title}</h1>
            <div className="flex items-center gap-3 mt-2 text-xs text-slate-400 font-mono flex-wrap">
              <span>
                Reporter: <strong className="text-slate-200">{issue.reporter?.name}</strong>
              </span>
              <span>•</span>
              <div className="flex items-center gap-1.5">
                <span>Assignee:</span>
                <select
                  value={issue.assigneeId || ''}
                  onChange={(e) =>
                    onUpdateIssue(issue.id, { assigneeId: e.target.value || undefined })
                  }
                  aria-label="Assignee selection"
                  className="bg-slate-950 border border-slate-800 rounded px-2 py-0.5 text-xs text-slate-200 focus:outline-none"
                >
                  <option value="">(Unassigned)</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <span>•</span>
              <span>Created: {new Date(issue.createdAt).toLocaleString()}</span>
            </div>
          </div>

          {/* Description */}
          <div className="p-4 rounded-lg bg-slate-950 border border-slate-800">
            <span className="text-[11px] font-mono uppercase text-slate-400 font-bold block mb-2">
              Description &amp; Steps
            </span>
            <p className="text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed">
              {issue.description}
            </p>
          </div>

          {/* AI Triage Copilot Summary */}
          {issue.aiTriageSummary && (
            <div className="p-4 rounded-lg bg-slate-950/90 border border-amber-800/40 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                <Flame className="w-4 h-4" />
                <span>AI Triage Analysis &amp; Reasoning</span>
              </div>
              <div className="p-2.5 rounded bg-slate-900 border border-slate-800 text-xs text-slate-300 space-y-1">
                <p className="leading-relaxed">{issue.aiTriageSummary.justification}</p>
                {issue.aiTriageSummary.componentDomain && (
                  <p className="text-[11px] font-mono text-slate-400 pt-1 border-t border-slate-800">
                    Domain Subsystem: {issue.aiTriageSummary.componentDomain}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Relationships Manager */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase font-bold text-slate-300 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-sky-400" />
                Semantic &amp; Linked Relationships
              </span>
              <button
                type="button"
                onClick={() => setIsAddingRel(!isAddingRel)}
                className="text-[11px] font-mono px-2.5 py-1 rounded bg-sky-950 hover:bg-sky-900 text-sky-300 border border-sky-800 flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3 h-3" /> Link Issue
              </button>
            </div>

            {/* Add Relation Form */}
            {isAddingRel && (
              <form
                onSubmit={handleCreateNewRelation}
                className="p-3.5 rounded-lg bg-slate-950 border border-sky-800/60 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <select
                    value={newRelType}
                    onChange={(e) => setNewRelType(e.target.value as RelationType)}
                    aria-label="Relationship type"
                    className="bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200 font-mono focus:outline-none"
                  >
                    <option value="DUPLICATE_OF">Duplicate of</option>
                    <option value="BLOCKS">Blocks</option>
                    <option value="DEPENDS_ON">Depends on</option>
                    <option value="CAUSED_BY">Caused by</option>
                    <option value="RELATED_TO">Related to</option>
                  </select>

                  <select
                    value={newRelTargetId}
                    onChange={(e) => setNewRelTargetId(e.target.value)}
                    required
                    aria-label="Target bug selection"
                    className="bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200 font-mono focus:outline-none"
                  >
                    <option value="">Select target bug...</option>
                    {otherIssues.map((oi) => (
                      <option key={oi.id} value={oi.id}>
                        {oi.key} — {oi.title.slice(0, 40)}
                      </option>
                    ))}
                  </select>
                </div>

                <input
                  type="text"
                  value={newRelReason}
                  onChange={(e) => setNewRelReason(e.target.value)}
                  placeholder="Reason / justification for link..."
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200 font-mono focus:outline-none"
                />

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingRel(false)}
                    className="px-3 py-1 rounded text-xs text-slate-400 hover:bg-slate-900 border border-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 rounded text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white"
                  >
                    Save Link
                  </button>
                </div>
              </form>
            )}

            {/* List Existing Relations */}
            {(!issue.relationsFrom || issue.relationsFrom.length === 0) &&
            (!issue.relationsTo || issue.relationsTo.length === 0) ? (
              <p className="text-xs text-slate-500 font-mono p-3 bg-slate-950 rounded border border-slate-800">
                No active relationships linked to this issue.
              </p>
            ) : (
              <div className="space-y-2">
                {[...(issue.relationsFrom || []), ...(issue.relationsTo || [])].map((rel) => {
                  const cfg = RELATION_CONFIG[rel.relationType];
                  const otherIssue = allIssues.find(
                    (i) =>
                      i.id ===
                      (rel.issueId === issue.id ? rel.relatedIssueId : rel.issueId)
                  );

                  return (
                    <div
                      key={rel.id}
                      className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="font-mono font-bold"
                            style={{ color: cfg.color }}
                          >
                            {cfg.label}
                          </span>
                          <span className="font-mono font-bold text-sky-400">
                            {otherIssue?.key || 'BUG-???'}
                          </span>
                          <span className="text-slate-300 font-medium">
                            {otherIssue?.title}
                          </span>
                        </div>
                        {rel.reason && (
                          <p className="text-[11px] text-slate-400">"{rel.reason}"</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {!rel.confirmedByHuman ? (
                          <button
                            type="button"
                            onClick={() => onConfirmRelation(rel.id)}
                            className="px-2 py-1 rounded text-[11px] font-mono bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/50 flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Confirm ({Math.round(rel.confidenceScore * 100)}%)
                          </button>
                        ) : (
                          <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Confirmed
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onDeleteRelation(rel.id)}
                          className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                          title="Remove relationship"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/80 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
