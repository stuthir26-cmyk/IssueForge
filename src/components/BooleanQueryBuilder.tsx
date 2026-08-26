'use client';

import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Filter,
  Save,
  Play,
  Layers,
  FolderPlus,
  Check,
  RotateCcw,
} from 'lucide-react';
import {
  Issue,
  QueryGroup,
  QueryRule,
  SavedQuery,
  User,
} from '@/types';

interface BooleanQueryBuilderProps {
  issues: Issue[];
  users: User[];
  savedQueries: SavedQuery[];
  onApplyQuery: (group: QueryGroup) => void;
  onSaveQuery: (name: string, group: QueryGroup) => Promise<void>;
  onClose?: () => void;
}

export const BooleanQueryBuilder: React.FC<BooleanQueryBuilderProps> = ({
  issues,
  users,
  savedQueries,
  onApplyQuery,
  onSaveQuery,
  onClose,
}) => {
  const [rootGroup, setRootGroup] = useState<QueryGroup>({
    id: 'root',
    combinator: 'AND',
    rules: [
      { id: 'r_1', field: 'priority', operator: 'equals', value: 'P1_BLOCKER' },
      { id: 'r_2', field: 'status', operator: 'not_equals', value: 'CLOSED' },
    ],
  });

  const [newViewName, setNewViewName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Evaluate query against issue dataset
  const evaluateRule = (issue: Issue, rule: QueryRule): boolean => {
    const val = (rule.value || '').toLowerCase();
    switch (rule.field) {
      case 'status':
        return rule.operator === 'equals'
          ? issue.status.toLowerCase() === val
          : issue.status.toLowerCase() !== val;
      case 'priority':
        return rule.operator === 'equals'
          ? issue.priority.toLowerCase() === val
          : issue.priority.toLowerCase() !== val;
      case 'severity':
        return rule.operator === 'equals'
          ? issue.severity.toLowerCase() === val
          : issue.severity.toLowerCase() !== val;
      case 'assignee':
        const assignee = (issue.assignee?.name || '').toLowerCase();
        return rule.operator === 'equals'
          ? assignee.includes(val) || issue.assigneeId === rule.value
          : !assignee.includes(val);
      case 'label':
        const hasLabel = issue.labels.some((l) => l.name.toLowerCase().includes(val));
        return rule.operator === 'equals' ? hasLabel : !hasLabel;
      case 'votes':
        const num = parseInt(rule.value, 10) || 0;
        return rule.operator === 'greater_than' ? issue.votesCount > num : issue.votesCount < num;
      case 'title':
        return rule.operator === 'contains'
          ? issue.title.toLowerCase().includes(val)
          : !issue.title.toLowerCase().includes(val);
      default:
        return true;
    }
  };

  const evaluateGroup = (issue: Issue, group: QueryGroup): boolean => {
    if (group.rules.length === 0) return true;

    if (group.combinator === 'AND') {
      return group.rules.every((item) =>
        'combinator' in item ? evaluateGroup(issue, item as QueryGroup) : evaluateRule(issue, item as QueryRule)
      );
    } else {
      return group.rules.some((item) =>
        'combinator' in item ? evaluateGroup(issue, item as QueryGroup) : evaluateRule(issue, item as QueryRule)
      );
    }
  };

  const matchingCount = issues.filter((i) => evaluateGroup(i, rootGroup)).length;

  const handleAddRule = (groupId: string) => {
    const newRule: QueryRule = {
      id: `r_${Date.now()}`,
      field: 'status',
      operator: 'equals',
      value: 'CONFIRMED',
    };

    setRootGroup((prev) => {
      const updateGroup = (g: QueryGroup): QueryGroup => {
        if (g.id === groupId) {
          return { ...g, rules: [...g.rules, newRule] };
        }
        return {
          ...g,
          rules: g.rules.map((r) => ('combinator' in r ? updateGroup(r as QueryGroup) : r)),
        };
      };
      return updateGroup(prev);
    });
  };

  const handleAddSubGroup = (groupId: string) => {
    const newGroup: QueryGroup = {
      id: `g_${Date.now()}`,
      combinator: 'OR',
      rules: [
        { id: `r_${Date.now()}_1`, field: 'severity', operator: 'equals', value: 'CRITICAL' },
        { id: `r_${Date.now()}_2`, field: 'votes', operator: 'greater_than', value: '10' },
      ],
    };

    setRootGroup((prev) => {
      const updateGroup = (g: QueryGroup): QueryGroup => {
        if (g.id === groupId) {
          return { ...g, rules: [...g.rules, newGroup] };
        }
        return {
          ...g,
          rules: g.rules.map((r) => ('combinator' in r ? updateGroup(r as QueryGroup) : r)),
        };
      };
      return updateGroup(prev);
    });
  };

  const handleRemoveRule = (ruleId: string) => {
    setRootGroup((prev) => {
      const updateGroup = (g: QueryGroup): QueryGroup => ({
        ...g,
        rules: g.rules
          .filter((r) => r.id !== ruleId)
          .map((r) => ('combinator' in r ? updateGroup(r as QueryGroup) : r)),
      });
      return updateGroup(prev);
    });
  };

  const handleRuleChange = (ruleId: string, updates: Partial<QueryRule>) => {
    setRootGroup((prev) => {
      const updateGroup = (g: QueryGroup): QueryGroup => ({
        ...g,
        rules: g.rules.map((r) => {
          if (r.id === ruleId) return { ...(r as QueryRule), ...updates };
          if ('combinator' in r) return updateGroup(r as QueryGroup);
          return r;
        }),
      });
      return updateGroup(prev);
    });
  };

  const handleToggleCombinator = (groupId: string) => {
    setRootGroup((prev) => {
      const updateGroup = (g: QueryGroup): QueryGroup => {
        if (g.id === groupId) {
          return { ...g, combinator: g.combinator === 'AND' ? 'OR' : 'AND' };
        }
        return {
          ...g,
          rules: g.rules.map((r) => ('combinator' in r ? updateGroup(r as QueryGroup) : r)),
        };
      };
      return updateGroup(prev);
    });
  };

  const handleSaveNamedView = async () => {
    if (!newViewName.trim()) return;
    setIsSaving(true);
    try {
      await onSaveQuery(newViewName.trim(), rootGroup);
      setNewViewName('');
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  const renderGroup = (group: QueryGroup, isRoot = false) => {
    return (
      <div
        key={group.id}
        className={`p-4 rounded-xl border space-y-3 transition-all ${
          isRoot
            ? 'bg-slate-900/90 border-slate-700/80 shadow-lg'
            : 'bg-slate-950/60 border-slate-800 ml-4 pl-4 border-l-4 border-l-cyan-500'
        }`}
      >
        {/* Group Header Controls */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-400 font-bold uppercase">Group:</span>
            <button
              type="button"
              onClick={() => handleToggleCombinator(group.id)}
              className={`px-2.5 py-0.5 rounded font-mono text-xs font-bold border transition-colors ${
                group.combinator === 'AND'
                  ? 'bg-sky-950 text-sky-300 border-sky-600/80 hover:bg-sky-900'
                  : 'bg-amber-950 text-amber-300 border-amber-600/80 hover:bg-amber-900'
              }`}
            >
              {group.combinator} (Click to toggle)
            </button>
            <span className="text-[11px] text-slate-500 font-mono">
              Match {group.combinator === 'AND' ? 'all' : 'any'} conditions below
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleAddRule(group.id)}
              className="text-[11px] font-mono px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> Add Rule
            </button>
            {isRoot && (
              <button
                type="button"
                onClick={() => handleAddSubGroup(group.id)}
                className="text-[11px] font-mono px-2 py-1 rounded bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-800 flex items-center gap-1"
              >
                <Layers className="w-3 h-3" /> Add Nested Group
              </button>
            )}
            {!isRoot && (
              <button
                type="button"
                onClick={() => handleRemoveRule(group.id)}
                className="text-slate-400 hover:text-rose-400 p-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Rules in Group */}
        <div className="space-y-2">
          {group.rules.map((item) => {
            if ('combinator' in item) {
              return renderGroup(item as QueryGroup, false);
            }

            const rule = item as QueryRule;
            return (
              <div
                key={rule.id}
                className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-slate-950/80 border border-slate-800 text-xs"
              >
                {/* Field */}
                <select
                  value={rule.field}
                  onChange={(e) =>
                    handleRuleChange(rule.id, { field: e.target.value as any })
                  }
                  aria-label="Query Field"
                  className="bg-slate-900 border border-slate-700/80 rounded px-2 py-1 text-slate-200 font-mono focus:outline-none"
                >
                  <option value="status">Status</option>
                  <option value="priority">Priority</option>
                  <option value="severity">Severity</option>
                  <option value="assignee">Assignee</option>
                  <option value="label">Label</option>
                  <option value="votes">Votes</option>
                  <option value="title">Title</option>
                </select>

                {/* Operator */}
                <select
                  value={rule.operator}
                  onChange={(e) =>
                    handleRuleChange(rule.id, { operator: e.target.value as any })
                  }
                  aria-label="Query Operator"
                  className="bg-slate-900 border border-slate-700/80 rounded px-2 py-1 text-slate-200 font-mono focus:outline-none"
                >
                  <option value="equals">equals</option>
                  <option value="not_equals">not equals</option>
                  <option value="contains">contains</option>
                  <option value="greater_than">&gt; greater than</option>
                  <option value="less_than">&lt; less than</option>
                </select>

                {/* Value */}
                {rule.field === 'status' ? (
                  <select
                    value={rule.value}
                    onChange={(e) => handleRuleChange(rule.id, { value: e.target.value })}
                    aria-label="Status value"
                    className="bg-slate-900 border border-slate-700/80 rounded px-2 py-1 text-slate-200 font-mono focus:outline-none flex-1 min-w-[140px]"
                  >
                    <option value="UNCONFIRMED">UNCONFIRMED</option>
                    <option value="CONFIRMED">CONFIRMED</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                    <option value="RESOLVED">RESOLVED</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                ) : rule.field === 'priority' ? (
                  <select
                    value={rule.value}
                    onChange={(e) => handleRuleChange(rule.id, { value: e.target.value })}
                    aria-label="Priority value"
                    className="bg-slate-900 border border-slate-700/80 rounded px-2 py-1 text-slate-200 font-mono focus:outline-none flex-1 min-w-[140px]"
                  >
                    <option value="P1_BLOCKER">P1_BLOCKER</option>
                    <option value="P2_HIGH">P2_HIGH</option>
                    <option value="P3_NORMAL">P3_NORMAL</option>
                    <option value="P4_LOW">P4_LOW</option>
                    <option value="P5_TRIVIAL">P5_TRIVIAL</option>
                  </select>
                ) : rule.field === 'severity' ? (
                  <select
                    value={rule.value}
                    onChange={(e) => handleRuleChange(rule.id, { value: e.target.value })}
                    aria-label="Severity value"
                    className="bg-slate-900 border border-slate-700/80 rounded px-2 py-1 text-slate-200 font-mono focus:outline-none flex-1 min-w-[140px]"
                  >
                    <option value="CRITICAL">CRITICAL</option>
                    <option value="MAJOR">MAJOR</option>
                    <option value="NORMAL">NORMAL</option>
                    <option value="MINOR">MINOR</option>
                    <option value="TRIVIAL">TRIVIAL</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    value={rule.value}
                    onChange={(e) => handleRuleChange(rule.id, { value: e.target.value })}
                    placeholder="Enter value..."
                    className="bg-slate-900 border border-slate-700/80 rounded px-2.5 py-1 text-slate-200 font-mono focus:outline-none flex-1 min-w-[140px]"
                  />
                )}

                {/* Remove Rule */}
                <button
                  type="button"
                  onClick={() => handleRemoveRule(rule.id)}
                  className="text-slate-500 hover:text-rose-400 p-1 transition-colors"
                  title="Remove condition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="w-full bg-slate-950 border border-slate-800 rounded-xl p-6 shadow-2xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Filter className="w-4 h-4 text-cyan-400" />
            Visual Boolean Chart Query Builder
          </h2>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            Construct complex multi-variable AND / OR filter trees and save them as named views.
          </p>
        </div>

        {/* Matched Count & Apply Button */}
        <div className="flex items-center gap-3">
          <div className="text-xs font-mono px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300">
            <span className="text-cyan-400 font-bold text-sm">{matchingCount}</span> issues matched
          </div>

          <button
            type="button"
            onClick={() => onApplyQuery(rootGroup)}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-600/20 transition-all"
          >
            <Play className="w-3.5 h-3.5" /> Apply Filter to Table
          </button>
        </div>
      </div>

      {/* Main Builder & Presets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Saved Views / Presets (4 Cols) */}
        <div className="lg:col-span-4 space-y-4">
          <span className="text-xs font-mono uppercase font-bold text-slate-400 block">
            Preset &amp; Saved Named Views
          </span>

          <div className="space-y-2">
            {savedQueries.map((sq) => (
              <div
                key={sq.id}
                onClick={() => {
                  setRootGroup(sq.queryJson);
                }}
                className="p-3 rounded-lg bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/50 cursor-pointer transition-all space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">{sq.name}</span>
                  {sq.isPreset && (
                    <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700">
                      preset
                    </span>
                  )}
                </div>
                {sq.description && (
                  <p className="text-[11px] text-slate-400 leading-snug">{sq.description}</p>
                )}
              </div>
            ))}
          </div>

          {/* Save Current Query As Named View */}
          <div className="p-3 rounded-lg bg-slate-900/40 border border-slate-800/80 space-y-2.5">
            <span className="text-[11px] font-mono text-slate-300 font-semibold block">
              Save Current Tree as Named View
            </span>
            <input
              type="text"
              value={newViewName}
              onChange={(e) => setNewViewName(e.target.value)}
              placeholder="e.g. High Priority Blockers"
              className="w-full bg-slate-950 border border-slate-700/80 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 font-mono"
            />
            <button
              type="button"
              disabled={isSaving || !newViewName.trim()}
              onClick={handleSaveNamedView}
              className="w-full py-1.5 rounded text-xs font-mono font-semibold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {saveSuccess ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">View Saved!</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save View</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right: Boolean Tree Builder (8 Cols) */}
        <div className="lg:col-span-8 space-y-4">
          <span className="text-xs font-mono uppercase font-bold text-slate-400 block">
            Condition Tree Structure
          </span>

          {renderGroup(rootGroup, true)}
        </div>
      </div>
    </div>
  );
};
