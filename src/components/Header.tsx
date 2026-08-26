'use client';

import React from 'react';
import Link from 'next/link';
import {
  Flame,
  GitBranch,
  Filter,
  Plus,
  RotateCcw,
  Keyboard,
  CheckCircle2,
  Table as TableIcon,
} from 'lucide-react';
import { User } from '@/types';

interface HeaderProps {
  currentView: 'table' | 'graph' | 'query';
  onViewChange: (view: 'table' | 'graph' | 'query') => void;
  currentUser: User | null;
  users: User[];
  onUserChange: (user: User) => void;
  onOpenCreateModal: () => void;
  onOpenShortcutsModal: () => void;
  onResetSeed: () => void;
  isResetting: boolean;
  totalIssuesCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onViewChange,
  currentUser,
  users,
  onUserChange,
  onOpenCreateModal,
  onOpenShortcutsModal,
  onResetSeed,
  isResetting,
  totalIssuesCount,
}) => {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-4">
      {/* Brand & Stats */}
      <div className="flex items-center gap-4">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 via-orange-600 to-rose-600 flex items-center justify-center shadow-md shadow-orange-500/20 group-hover:scale-105 transition-transform">
            <Flame className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-base tracking-tight text-slate-100 group-hover:text-amber-400 transition-colors">
                IssueForge
              </span>
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/30">
                AI Triage Copilot
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono">
              Bugzilla Speed · pgvector · Semantic Graph
            </p>
          </div>
        </Link>

        {/* View Switcher Tabs */}
        <div className="hidden md:flex items-center bg-slate-900/90 p-1 rounded-lg border border-slate-800/80 text-xs">
          <button
            onClick={() => onViewChange('table')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all ${
              currentView === 'table'
                ? 'bg-slate-800 text-sky-400 shadow-sm border border-slate-700/60'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Dense Bugzilla Table (Press 't')"
          >
            <TableIcon className="w-3.5 h-3.5" />
            <span>Dense Table</span>
            <span className="ml-1 text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-300">
              {totalIssuesCount}
            </span>
          </button>

          <button
            onClick={() => onViewChange('graph')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all ${
              currentView === 'graph'
                ? 'bg-slate-800 text-amber-400 shadow-sm border border-slate-700/60'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Bug Relationship Graph (Press 'g')"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>Bug Graph</span>
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
            </span>
          </button>

          <button
            onClick={() => onViewChange('query')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all ${
              currentView === 'query'
                ? 'bg-slate-800 text-cyan-400 shadow-sm border border-slate-700/60'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Advanced Boolean Query Builder"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Query Builder</span>
          </button>
        </div>
      </div>

      {/* Right Controls & Actions */}
      <div className="flex items-center gap-2.5">
        {/* Reset Demo Seed */}
        <button
          onClick={onResetSeed}
          disabled={isResetting}
          className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 hover:text-amber-400 px-2.5 py-1.5 rounded-lg border border-slate-800 hover:border-amber-500/40 bg-slate-900/60 transition-colors"
          title="Reset database to fresh demo seed with near-duplicate bug pairs"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin text-amber-400' : ''}`} />
          <span>{isResetting ? 'Resetting...' : 'Reset Demo Data'}</span>
        </button>

        {/* Keyboard Shortcuts Trigger */}
        <button
          onClick={onOpenShortcutsModal}
          className="text-slate-400 hover:text-slate-200 p-2 rounded-lg border border-slate-800 hover:border-slate-700 bg-slate-900/60 transition-colors"
          title="Keyboard Shortcuts (Press '?')"
        >
          <Keyboard className="w-4 h-4" />
        </button>

        {/* User Switcher for Demo */}
        {users.length > 0 && currentUser && (
          <div className="flex items-center gap-1.5 pl-2 border-l border-slate-800">
            <span className="text-[11px] text-slate-500 hidden lg:inline">User:</span>
            <select
              value={currentUser.id}
              onChange={(e) => {
                const u = users.find((x) => x.id === e.target.value);
                if (u) onUserChange(u);
              }}
              aria-label="Active Demo User"
              className="text-xs bg-slate-900 border border-slate-700/70 text-slate-200 rounded-md px-2 py-1 font-medium focus:outline-none focus:border-sky-500 cursor-pointer"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role.split(' ')[0]})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* New Issue Button */}
        <button
          onClick={onOpenCreateModal}
          className="flex items-center gap-1.5 text-xs font-semibold bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white px-3.5 py-1.5 rounded-lg shadow-md shadow-sky-500/20 active:scale-95 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>New Issue</span>
          <span className="text-[10px] font-mono opacity-70 bg-white/20 px-1 py-0.2 rounded">c</span>
        </button>
      </div>
    </header>
  );
};
