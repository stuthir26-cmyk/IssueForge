import type { IssuePriority, IssueSeverity, IssueStatus, RelationType } from '../types';

export const STATUS_CONFIG: Record<
  IssueStatus,
  { label: string; bg: string; text: string; border: string; dot: string; description: string }
> = {
  UNCONFIRMED: {
    label: 'UNCONFIRMED',
    bg: 'bg-amber-950/40',
    text: 'text-amber-300',
    border: 'border-amber-700/60',
    dot: 'bg-amber-400',
    description: 'Freshly filed issue awaiting triage verification',
  },
  CONFIRMED: {
    label: 'CONFIRMED',
    bg: 'bg-blue-950/40',
    text: 'text-blue-300',
    border: 'border-blue-700/60',
    dot: 'bg-blue-400',
    description: 'Verified bug confirmed by triage or engineer',
  },
  IN_PROGRESS: {
    label: 'IN_PROGRESS',
    bg: 'bg-cyan-950/40',
    text: 'text-cyan-300',
    border: 'border-cyan-700/60',
    dot: 'bg-cyan-400',
    description: 'Active development or patch in review',
  },
  RESOLVED: {
    label: 'RESOLVED',
    bg: 'bg-emerald-950/40',
    text: 'text-emerald-300',
    border: 'border-emerald-700/60',
    dot: 'bg-emerald-400',
    description: 'Fix merged, waiting for QA verification',
  },
  VERIFIED: {
    label: 'VERIFIED',
    bg: 'bg-purple-950/40',
    text: 'text-purple-300',
    border: 'border-purple-700/60',
    dot: 'bg-purple-400',
    description: 'QA confirmed fix in staging/production',
  },
  CLOSED: {
    label: 'CLOSED',
    bg: 'bg-zinc-800/40',
    text: 'text-zinc-400',
    border: 'border-zinc-700/60',
    dot: 'bg-zinc-500',
    description: 'Issue lifecycle complete',
  },
};

export const PRIORITY_CONFIG: Record<
  IssuePriority,
  { label: string; code: string; bg: string; text: string; border: string; level: number }
> = {
  P1_BLOCKER: {
    label: 'P1 · Blocker',
    code: 'P1',
    bg: 'bg-rose-950/60',
    text: 'text-rose-300',
    border: 'border-rose-700/80',
    level: 1,
  },
  P2_HIGH: {
    label: 'P2 · High',
    code: 'P2',
    bg: 'bg-orange-950/50',
    text: 'text-orange-300',
    border: 'border-orange-700/70',
    level: 2,
  },
  P3_NORMAL: {
    label: 'P3 · Normal',
    code: 'P3',
    bg: 'bg-sky-950/40',
    text: 'text-sky-300',
    border: 'border-sky-700/60',
    level: 3,
  },
  P4_LOW: {
    label: 'P4 · Low',
    code: 'P4',
    bg: 'bg-slate-900/50',
    text: 'text-slate-400',
    border: 'border-slate-700/50',
    level: 4,
  },
  P5_TRIVIAL: {
    label: 'P5 · Trivial',
    code: 'P5',
    bg: 'bg-zinc-900/40',
    text: 'text-zinc-500',
    border: 'border-zinc-800/50',
    level: 5,
  },
};

export const SEVERITY_CONFIG: Record<
  IssueSeverity,
  { label: string; bg: string; text: string; border: string; iconColor: string }
> = {
  CRITICAL: {
    label: 'Critical',
    bg: 'bg-red-950/60',
    text: 'text-red-300',
    border: 'border-red-600/70',
    iconColor: '#ef4444',
  },
  MAJOR: {
    label: 'Major',
    bg: 'bg-amber-950/50',
    text: 'text-amber-300',
    border: 'border-amber-600/60',
    iconColor: '#f59e0b',
  },
  NORMAL: {
    label: 'Normal',
    bg: 'bg-slate-900/50',
    text: 'text-slate-300',
    border: 'border-slate-700/50',
    iconColor: '#94a3b8',
  },
  MINOR: {
    label: 'Minor',
    bg: 'bg-zinc-900/40',
    text: 'text-zinc-400',
    border: 'border-zinc-800/50',
    iconColor: '#71717a',
  },
  TRIVIAL: {
    label: 'Trivial',
    bg: 'bg-zinc-950/30',
    text: 'text-zinc-500',
    border: 'border-zinc-800/40',
    iconColor: '#52525b',
  },
  ENHANCEMENT: {
    label: 'Enhancement',
    bg: 'bg-teal-950/40',
    text: 'text-teal-300',
    border: 'border-teal-700/50',
    iconColor: '#14b8a6',
  },
};

export const RELATION_CONFIG: Record<
  RelationType,
  { label: string; color: string; dashArray: string; description: string }
> = {
  DUPLICATE_OF: {
    label: 'Duplicate of',
    color: '#f97316', // Orange
    dashArray: '5,5',
    description: 'Describes the exact same underlying root issue or failure mode',
  },
  BLOCKS: {
    label: 'Blocks',
    color: '#ef4444', // Red
    dashArray: '0',
    description: 'Prevents work or resolution of target issue',
  },
  DEPENDS_ON: {
    label: 'Depends on',
    color: '#3b82f6', // Blue
    dashArray: '0',
    description: 'Requires target issue to be resolved first',
  },
  CAUSED_BY: {
    label: 'Caused by',
    color: '#a855f7', // Purple
    dashArray: '4,2',
    description: 'Direct side-effect or regression triggered by target issue',
  },
  RELATED_TO: {
    label: 'Related to',
    color: '#10b981', // Emerald
    dashArray: '2,2',
    description: 'Shared subsystem or thematic connection',
  },
};
