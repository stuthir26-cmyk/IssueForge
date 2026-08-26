'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Search, X, Sparkles, SlidersHorizontal, HelpCircle } from 'lucide-react';
import { SEARCH_AUTOCOMPLETE_OPTIONS } from '@/lib/search-parser';

interface SmartSearchBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  totalResults: number;
}

export const SmartSearchBar: React.FC<SmartSearchBarProps> = ({
  query,
  onQueryChange,
  inputRef,
  totalResults,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedTokenIndex, setSelectedTokenIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close suggestions when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleApplySuggestion = (suggestion: string) => {
    const trimmed = query.trim();
    if (!trimmed) {
      onQueryChange(suggestion + ' ');
    } else {
      onQueryChange(`${trimmed} ${suggestion} `);
    }
    setIsOpen(false);
    if (inputRef?.current) {
      inputRef.current.focus();
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <div className="absolute left-3 text-slate-400 pointer-events-none flex items-center gap-1.5">
          <Search className="w-4 h-4 text-sky-400" />
        </div>

        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder="Filter issues with syntax: status:open priority:high assignee:me label:regression votes:>5"
          className="w-full bg-slate-900/90 border border-slate-700/80 rounded-lg pl-9 pr-24 py-2 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all"
        />

        <div className="absolute right-2.5 flex items-center gap-1.5 text-[11px]">
          {query ? (
            <button
              onClick={() => {
                onQueryChange('');
                if (inputRef?.current) inputRef.current.focus();
              }}
              className="text-slate-400 hover:text-slate-200 p-1 hover:bg-slate-800 rounded transition-colors"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700/50">
              /
            </span>
          )}
          <span className="text-slate-500 font-mono text-[10px] pl-1 border-l border-slate-800">
            {totalResults} matched
          </span>
        </div>
      </div>

      {/* Autocomplete Dropdown */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-slate-900 border border-slate-700/80 rounded-lg shadow-2xl z-50 overflow-hidden backdrop-blur-xl divide-y divide-slate-800/80">
          <div className="p-2 bg-slate-950/60 flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1 font-semibold text-slate-300">
              <Sparkles className="w-3 h-3 text-amber-400" />
              Smart Search Syntax Autocomplete
            </span>
            <span className="text-[10px] text-slate-500">Combine multiple filters with space</span>
          </div>

          <div className="max-h-72 overflow-y-auto p-2 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {SEARCH_AUTOCOMPLETE_OPTIONS.map((opt) => (
              <div key={opt.prefix} className="p-2 rounded-md bg-slate-950/40 border border-slate-800/60">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-mono font-semibold text-sky-400">{opt.prefix}</span>
                  <span className="text-[10px] text-slate-400">{opt.description}</span>
                </div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {opt.values.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => handleApplySuggestion(`${opt.prefix}${v}`)}
                      className="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-800 hover:bg-sky-950 hover:text-sky-300 hover:border-sky-700/60 border border-slate-700/60 text-slate-300 transition-colors"
                    >
                      {opt.prefix}{v}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Quick Presets */}
          <div className="p-2 bg-slate-950/80 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-400 text-[10px] uppercase font-semibold">Quick Presets:</span>
            <button
              onClick={() => handleApplySuggestion('status:open priority:blocker')}
              className="px-2 py-0.5 rounded bg-rose-950/60 text-rose-300 border border-rose-800/60 hover:bg-rose-900/60"
            >
              status:open priority:blocker
            </button>
            <button
              onClick={() => handleApplySuggestion('assignee:alice label:profile')}
              className="px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-800/60 hover:bg-emerald-900/60"
            >
              assignee:alice label:profile
            </button>
            <button
              onClick={() => handleApplySuggestion('votes:>10')}
              className="px-2 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-800/60 hover:bg-amber-900/60"
            >
              votes:&gt;10
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
