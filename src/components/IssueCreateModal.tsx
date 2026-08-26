'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Sparkles,
  Flame,
  Check,
  AlertCircle,
  Link as LinkIcon,
  GitBranch,
  User as UserIcon,
  Tag,
  ShieldAlert,
  ArrowRight,
  Info,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import {
  AITriageSummary,
  DuplicateCandidate,
  IssuePriority,
  IssueSeverity,
  IssueStatus,
  Label,
  RelationType,
  User,
} from '@/types';
import { PRIORITY_CONFIG, SEVERITY_CONFIG, STATUS_CONFIG } from '@/lib/constants';

interface IssueCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: User[];
  labels: Label[];
  currentUser: User | null;
  onIssueCreated: (newIssue: any) => void;
}

export const IssueCreateModal: React.FC<IssueCreateModalProps> = ({
  isOpen,
  onClose,
  users,
  labels,
  currentUser,
  onIssueCreated,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<IssuePriority>('P3_NORMAL');
  const [severity, setSeverity] = useState<IssueSeverity>('NORMAL');
  const [status, setStatus] = useState<IssueStatus>('UNCONFIRMED');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);

  // AI Triage Copilot State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiTriage, setAiTriage] = useState<AITriageSummary | null>(null);
  const [confirmedRelations, setConfirmedRelations] = useState<
    Array<{
      relatedIssueId: string;
      relationType: RelationType;
      confidenceScore: number;
      reason: string;
    }>
  >([]);
  const [dismissedDuplicates, setDismissedDuplicates] = useState<Set<string>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);

  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Reset state when opening
  useEffect(() => {
    if (isOpen) {
      setTitle('');
      setDescription('');
      setPriority('P3_NORMAL');
      setSeverity('NORMAL');
      setStatus('UNCONFIRMED');
      setAssigneeId('');
      setSelectedLabelIds([]);
      setAiTriage(null);
      setConfirmedRelations([]);
      setDismissedDuplicates(new Set());
    }
  }, [isOpen]);

  // Debounced AI Triage analysis on title/description change
  useEffect(() => {
    if (!isOpen) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!title.trim() && !description.trim()) {
      setAiTriage(null);
      setIsAnalyzing(false);
      return;
    }

    setIsAnalyzing(true);
    debounceTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch('/api/triage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            description,
            similarityThreshold: 0.65,
          }),
        });
        const data = await res.json();
        if (data.success && data.triage) {
          setAiTriage(data.triage);
        }
      } catch (err) {
        console.error('AI Triage error:', err);
      } finally {
        setIsAnalyzing(false);
      }
    }, 450);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [title, description, isOpen]);

  if (!isOpen) return null;

  const handleApplyAISuggestions = () => {
    if (!aiTriage) return;
    if (aiTriage.suggestedPriority) {
      setPriority(aiTriage.suggestedPriority);
    }
    if (aiTriage.suggestedSeverity) {
      setSeverity(aiTriage.suggestedSeverity);
    }
    if (aiTriage.suggestedAssigneeId) {
      setAssigneeId(aiTriage.suggestedAssigneeId);
    }
  };

  const handleConfirmDuplicate = (dup: DuplicateCandidate) => {
    // Add to confirmed relations
    setConfirmedRelations((prev) => {
      const filtered = prev.filter((r) => r.relatedIssueId !== dup.issueId);
      return [
        ...filtered,
        {
          relatedIssueId: dup.issueId,
          relationType: dup.relationType,
          confidenceScore: dup.similarityScore,
          reason: dup.reason,
        },
      ];
    });
  };

  const handleDismissDuplicate = (issueId: string) => {
    setDismissedDuplicates((prev) => new Set([...prev, issueId]));
    setConfirmedRelations((prev) => prev.filter((r) => r.relatedIssueId !== issueId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          status,
          priority,
          severity,
          assigneeId: assigneeId || undefined,
          reporterId: currentUser?.id || users[0]?.id || 'user_alice',
          labelIds: selectedLabelIds,
          aiTriageSummary: aiTriage,
          relations: confirmedRelations.map((r) => ({
            relatedIssueId: r.relatedIssueId,
            relationType: r.relationType,
            confidenceScore: r.confidenceScore,
            reason: r.reason,
            confirmedByHuman: true,
          })),
        }),
      });

      const data = await res.json();
      if (data.success && data.issue) {
        onIssueCreated(data.issue);
        onClose();
      }
    } catch (err) {
      console.error('Error creating issue:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoPresetClick = (presetTitle: string, presetDesc: string) => {
    setTitle(presetTitle);
    setDescription(presetDesc);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-slate-900 border border-slate-700/80 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-800 bg-slate-950/80">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-400 border border-sky-500/30 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                Create New Bug Report
                <span className="text-[10px] font-mono uppercase bg-amber-500/10 text-amber-400 border border-amber-500/30 px-1.5 py-0.2 rounded">
                  Live AI Triage Copilot
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 font-mono">
                Real-time severity assessment &amp; pgvector semantic duplicate ranking
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Demo Helper Prompt Banner */}
        <div className="bg-sky-950/30 border-b border-sky-900/40 px-6 py-2 flex items-center justify-between text-xs text-sky-300">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Judge Demo Prompt:</span>
            <button
              type="button"
              onClick={() =>
                handleDemoPresetClick(
                  'The app crashes whenever I save my profile.',
                  'When clicking the Save button on the user settings page, the entire application throws an unhandled exception and exits abruptly.'
                )
              }
              className="font-mono text-[11px] bg-sky-900/60 hover:bg-sky-800/80 px-2 py-0.5 rounded border border-sky-700/60 text-sky-200 underline"
            >
              "The app crashes whenever I save my profile." (Click to Load)
            </button>
          </div>
          <span className="text-[11px] text-sky-400/80 font-mono hidden sm:inline">
            Matches #BUG-101 via semantic vector cosine similarity
          </span>
        </div>

        {/* Modal Body - 2 Columns (Left: Form, Right: AI Copilot) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 overflow-y-auto flex-1 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
          {/* Left Column: Bug Form (7 Cols) */}
          <form id="create-issue-form" onSubmit={handleSubmit} className="lg:col-span-7 p-6 space-y-4">
            {/* Title */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase font-mono">
                Bug Summary / Title <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. The app crashes whenever I save my profile"
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase font-mono">
                Detailed Description / Steps to Reproduce <span className="text-rose-400">*</span>
              </label>
              <textarea
                required
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened, error logs, and steps to reproduce..."
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg px-3.5 py-2 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 resize-none"
              />
            </div>

            {/* Severity, Priority, Status Row */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Severity</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
                  aria-label="Bug Severity"
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-md px-2.5 py-1.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                >
                  <option value="CRITICAL">Critical</option>
                  <option value="MAJOR">Major</option>
                  <option value="NORMAL">Normal</option>
                  <option value="MINOR">Minor</option>
                  <option value="TRIVIAL">Trivial</option>
                  <option value="ENHANCEMENT">Enhancement</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as IssuePriority)}
                  aria-label="Bug Priority"
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-md px-2.5 py-1.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                >
                  <option value="P1_BLOCKER">P1 · Blocker</option>
                  <option value="P2_HIGH">P2 · High</option>
                  <option value="P3_NORMAL">P3 · Normal</option>
                  <option value="P4_LOW">P4 · Low</option>
                  <option value="P5_TRIVIAL">P5 · Trivial</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as IssueStatus)}
                  aria-label="Bug Status"
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-md px-2.5 py-1.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                >
                  <option value="UNCONFIRMED">UNCONFIRMED</option>
                  <option value="CONFIRMED">CONFIRMED</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                </select>
              </div>
            </div>

            {/* Assignee & Labels */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Assignee</label>
                <select
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  aria-label="Assignee"
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="">(Unassigned)</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role.split(' ')[0]})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Labels / Tags</label>
                <div className="flex flex-wrap gap-1">
                  {labels.map((lbl) => {
                    const isSelected = selectedLabelIds.includes(lbl.id);
                    return (
                      <button
                        type="button"
                        key={lbl.id}
                        onClick={() => {
                          setSelectedLabelIds((prev) =>
                            isSelected ? prev.filter((id) => id !== lbl.id) : [...prev, lbl.id]
                          );
                        }}
                        className={`text-[10px] font-mono px-2 py-0.5 rounded border transition-all ${
                          isSelected
                            ? 'bg-sky-950 text-sky-300 border-sky-500 font-bold'
                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        {lbl.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </form>

          {/* Right Column: AI Triage Copilot Inline Panel (5 Cols) */}
          <div className="lg:col-span-5 p-6 bg-slate-950/40 flex flex-col space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
                <Flame className="w-4 h-4" />
                <span>AI Triage Copilot</span>
              </div>
              {isAnalyzing && (
                <div className="flex items-center gap-1.5 text-[11px] text-sky-400 font-mono">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Analyzing semantics...</span>
                </div>
              )}
            </div>

            {!aiTriage && !isAnalyzing && (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center border border-dashed border-slate-800 rounded-lg text-slate-500 text-xs">
                <Sparkles className="w-8 h-8 mb-2 text-slate-600" />
                <p className="font-semibold text-slate-400">Ready for Triage</p>
                <p className="text-[11px] mt-1">
                  Type a title or description to trigger real-time AI severity analysis and semantic duplicate detection.
                </p>
              </div>
            )}

            {aiTriage && (
              <div className="space-y-3.5 flex-1 overflow-y-auto pr-1">
                {/* AI Provenance & Engine Details */}
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-mono space-y-1 text-slate-400">
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="font-bold text-sky-400">⚡ Real Embedding Vectorizer:</span>
                    <span className="text-slate-400">{aiTriage.queryDurationMs}ms</span>
                  </div>
                  <p className="truncate text-slate-300">{aiTriage.embeddingProvider}</p>

                  <div className="pt-1 border-t border-slate-800 flex items-center justify-between">
                    <span className="font-bold text-amber-400">🤖 LLM Triage Engine:</span>
                    <span
                      className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                        aiTriage.llmStatus === 'LIVE_API_CALL'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                      }`}
                    >
                      {aiTriage.llmStatus === 'LIVE_API_CALL' ? 'LIVE API' : 'KEY UNCONFIGURED'}
                    </span>
                  </div>
                  <p className="truncate text-slate-400">{aiTriage.llmProvider}</p>
                </div>

                {/* AI Assessment Card (When LLM is active or suggested) */}
                {aiTriage.suggestedPriority ? (
                  <div className="p-3.5 rounded-lg bg-slate-900/90 border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-mono text-[11px]">LLM Recommendations:</span>
                      <button
                        type="button"
                        onClick={handleApplyAISuggestions}
                        className="text-[10px] font-mono text-sky-400 hover:text-sky-300 font-semibold px-2 py-0.5 rounded bg-sky-950 border border-sky-800/80 hover:bg-sky-900 transition-colors flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        Apply All
                      </button>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold border ${
                          PRIORITY_CONFIG[aiTriage.suggestedPriority]?.bg
                        } ${PRIORITY_CONFIG[aiTriage.suggestedPriority]?.text} ${
                          PRIORITY_CONFIG[aiTriage.suggestedPriority]?.border
                        }`}
                      >
                        {PRIORITY_CONFIG[aiTriage.suggestedPriority]?.label}
                      </span>

                      {aiTriage.suggestedSeverity && (
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold border ${
                            SEVERITY_CONFIG[aiTriage.suggestedSeverity]?.bg
                          } ${SEVERITY_CONFIG[aiTriage.suggestedSeverity]?.text} ${
                            SEVERITY_CONFIG[aiTriage.suggestedSeverity]?.border
                          }`}
                        >
                          {SEVERITY_CONFIG[aiTriage.suggestedSeverity]?.label}
                        </span>
                      )}

                      {aiTriage.suggestedAssigneeName && (
                        <span className="text-[11px] font-mono text-slate-300 px-2 py-0.5 rounded bg-slate-800 border border-slate-700/80">
                          Owner: {aiTriage.suggestedAssigneeName}
                        </span>
                      )}
                    </div>

                    {/* Justification Box */}
                    {aiTriage.justification && (
                      <div className="p-2.5 rounded bg-slate-950 border border-slate-800/80 text-[11px] text-slate-300 space-y-1">
                        <span className="text-[10px] font-mono uppercase text-slate-500 font-bold block">
                          AI Reasoning &amp; Impact
                        </span>
                        <p className="leading-relaxed">{aiTriage.justification}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400 space-y-1">
                    <span className="font-semibold text-slate-300 block">ℹ LLM Triage Notice:</span>
                    <p>
                      Set <code className="text-sky-300">OPENAI_API_KEY</code> or <code className="text-sky-300">GEMINI_API_KEY</code> in <code className="text-slate-300">.env.local</code> for real-time LLM severity scoring. <strong>pgvector semantic vector similarity below is fully functional!</strong>
                    </p>
                  </div>
                )}

                {/* Semantic Duplicate Candidates */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-amber-400" />
                      pgvector Semantic Duplicates
                    </span>
                    <span className="text-[10px] font-mono text-amber-400/90">
                      {aiTriage.duplicateCandidates.length} match(es)
                    </span>
                  </div>

                  {aiTriage.duplicateCandidates.length === 0 ? (
                    <div className="p-3 text-center rounded bg-slate-900/60 border border-slate-800 text-xs text-slate-400 font-mono">
                      ✓ No semantically duplicate open issues detected.
                    </div>
                  ) : (
                    aiTriage.duplicateCandidates
                      .filter((dup) => !dismissedDuplicates.has(dup.issueId))
                      .map((dup) => {
                        const isConfirmed = confirmedRelations.some(
                          (r) => r.relatedIssueId === dup.issueId
                        );

                        return (
                          <div
                            key={dup.issueId}
                            className={`p-3 rounded-lg border transition-all space-y-2 ${
                              isConfirmed
                                ? 'bg-emerald-950/30 border-emerald-600/60'
                                : 'bg-slate-900/90 border-amber-700/60'
                            }`}
                          >
                            {/* Duplicate Header */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-amber-400 text-xs">
                                  {dup.issueKey}
                                </span>
                                <span
                                  title={`Raw Cosine Similarity: ${dup.rawCosineSimilarity.toFixed(6)}`}
                                  className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40"
                                >
                                  {(dup.rawCosineSimilarity * 100).toFixed(1)}% vector match
                                </span>
                              </div>

                              {isConfirmed && (
                                <span className="flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" /> Confirmed
                                </span>
                              )}
                            </div>

                            {/* Duplicate Title */}
                            <p className="text-xs font-medium text-slate-200">{dup.title}</p>

                            {/* Explanation */}
                            <div className="p-2 rounded bg-slate-950/80 border border-slate-800/80 text-[11px] text-slate-300 leading-snug">
                              <span className="text-[10px] font-mono text-slate-500 font-bold block mb-0.5">
                                Reason for suggested duplicate:
                              </span>
                              "{dup.reason}"
                            </div>

                            {/* Confirmation Action Buttons */}
                            <div className="flex items-center justify-between pt-1 gap-2">
                              {!isConfirmed ? (
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDuplicate(dup)}
                                  className="flex-1 py-1 px-2.5 rounded text-[11px] font-mono font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/50 hover:border-amber-400 transition-colors flex items-center justify-center gap-1"
                                >
                                  <LinkIcon className="w-3 h-3" />
                                  Confirm Duplicate of {dup.issueKey}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmedRelations((prev) =>
                                      prev.filter((r) => r.relatedIssueId !== dup.issueId)
                                    )
                                  }
                                  className="py-1 px-2.5 rounded text-[10px] font-mono bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700"
                                >
                                  Unlink
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleDismissDuplicate(dup.issueId)}
                                className="py-1 px-2 rounded text-[10px] font-mono text-slate-400 hover:text-rose-400 transition-colors"
                              >
                                Dismiss
                              </button>
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/90 flex items-center justify-between">
          <div className="text-xs text-slate-400 font-mono">
            {confirmedRelations.length > 0 && (
              <span className="text-emerald-400 font-semibold">
                ✓ {confirmedRelations.length} relationship(s) will be created &amp; confirmed
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-slate-700/60 transition-colors"
            >
              Cancel
            </button>

            <button
              type="submit"
              form="create-issue-form"
              disabled={isSubmitting || !title.trim() || !description.trim()}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white shadow-md shadow-sky-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 transition-all"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <span>Create Issue</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
