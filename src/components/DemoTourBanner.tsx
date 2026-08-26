'use client';

import React, { useState } from 'react';
import {
  Flame,
  CheckCircle2,
  GitBranch,
  Search,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Keyboard,
  ArrowRight,
} from 'lucide-react';

interface DemoTourBannerProps {
  onStartDemoCreate: () => void;
  onGoToGraph: () => void;
  onGoToTable: () => void;
}

export const DemoTourBanner: React.FC<DemoTourBannerProps> = ({
  onStartDemoCreate,
  onGoToGraph,
  onGoToTable,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);

  return (
    <div className="w-full bg-gradient-to-r from-slate-900 via-slate-900/95 to-slate-950 border border-amber-500/30 rounded-xl p-3 sm:p-4 shadow-xl mb-4 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center">
            <Flame className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="font-bold text-slate-100 flex items-center gap-1.5">
              3-Minute Judge Demo Flow
              <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 px-1.5 py-0.2 rounded border border-amber-500/30">
                RECOMMENDED SEQUENCE
              </span>
            </span>
          </div>
        </div>

        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="text-slate-400 hover:text-slate-200 p-1 rounded hover:bg-slate-800 flex items-center gap-1 font-mono text-[11px]"
        >
          <span>{isExpanded ? 'Collapse' : 'Expand Guide'}</span>
          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {isExpanded && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3 pt-3 border-t border-slate-800/80">
          {/* Step 1 */}
          <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-sky-400 font-bold">
              <span>1. Dense Bugzilla Table</span>
              <span className="text-slate-500">Step 1</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              Review 15+ dense seeded bugs. Test optimistic inline dropdown editing on Status &amp; Priority.
            </p>
            <button
              onClick={onGoToTable}
              className="text-[10px] font-mono text-sky-400 hover:underline flex items-center gap-1 pt-1"
            >
              <span>View Table (Press 't')</span> <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {/* Step 2 */}
          <div className="p-2.5 rounded-lg bg-slate-950/60 border border-amber-500/30 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-amber-400 font-bold">
              <span>2. AI Triage &amp; Duplicate</span>
              <span className="text-amber-500">Step 2</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              Click "New Issue" (or press 'c'). Paste: <em>"The app crashes whenever I save my profile."</em>
            </p>
            <button
              onClick={onStartDemoCreate}
              className="text-[10px] font-mono text-amber-300 font-bold bg-amber-500/20 hover:bg-amber-500/30 px-2 py-0.5 rounded border border-amber-500/40 flex items-center gap-1 mt-1"
            >
              <Sparkles className="w-3 h-3" />
              <span>Launch Demo Creator</span>
            </button>
          </div>

          {/* Step 3 */}
          <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-emerald-400 font-bold">
              <span>3. Confirm Duplicate</span>
              <span className="text-slate-500">Step 3</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              See AI identify #BUG-101 with ~91% similarity and reasoning. Click <strong>Confirm Duplicate</strong>.
            </p>
          </div>

          {/* Step 4 */}
          <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-purple-400 font-bold">
              <span>4. Interactive Bug Graph</span>
              <span className="text-slate-500">Step 4</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              Switch to Bug Graph to see the new edge with AI confidence badge and test 1-click confirmation.
            </p>
            <button
              onClick={onGoToGraph}
              className="text-[10px] font-mono text-purple-400 hover:underline flex items-center gap-1 pt-1"
            >
              <span>Open Graph (Press 'g')</span> <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
