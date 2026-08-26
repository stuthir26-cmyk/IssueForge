'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Header } from '@/components/Header';
import { SmartSearchBar } from '@/components/SmartSearchBar';
import { DenseIssueTable } from '@/components/DenseIssueTable';
import { BugGraphView } from '@/components/BugGraphView';
import { BooleanQueryBuilder } from '@/components/BooleanQueryBuilder';
import { IssueCreateModal } from '@/components/IssueCreateModal';
import { IssueDetailModal } from '@/components/IssueDetailModal';
import { KeyboardShortcutsModal } from '@/components/KeyboardShortcutsModal';
import { DemoTourBanner } from '@/components/DemoTourBanner';
import {
  Issue,
  IssuePriority,
  IssueSeverity,
  IssueStatus,
  Label,
  QueryGroup,
  RelationType,
  SavedQuery,
  User,
} from '@/types';
import { filterIssues, parseSearchQuery } from '@/lib/search-parser';
import confetti from 'canvas-confetti';

export default function IssueForgeHome() {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [savedQueries, setSavedQueries] = useState<SavedQuery[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const [currentView, setCurrentView] = useState<'table' | 'graph' | 'query'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [sortField, setSortField] = useState<'votes' | 'key' | 'priority' | 'updated'>('votes');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Modals & Drawers
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [selectedDetailIssue, setSelectedDetailIssue] = useState<Issue | null>(null);
  const [isResetting, setIsResetting] = useState(false);
  const [statusNotification, setStatusNotification] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Fetch initial data
  const fetchData = useCallback(async () => {
    try {
      const [issuesRes, usersRes, labelsRes, queriesRes] = await Promise.all([
        fetch('/api/issues'),
        fetch('/api/users'),
        fetch('/api/labels'),
        fetch('/api/saved-queries'),
      ]);

      const [issuesData, usersData, labelsData, queriesData] = await Promise.all([
        issuesRes.json(),
        usersRes.json(),
        labelsRes.json(),
        queriesRes.json(),
      ]);

      if (issuesData.success) setIssues(issuesData.issues || []);
      if (usersData.success) {
        setUsers(usersData.users || []);
        if (usersData.users?.length > 0 && !currentUser) {
          setCurrentUser(usersData.users[0]);
        }
      }
      if (labelsData.success) setLabels(labelsData.labels || []);
      if (queriesData.success) setSavedQueries(queriesData.queries || []);
    } catch (err) {
      console.error('Error loading data:', err);
    }
  }, [currentUser]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Show status notification toast
  const showNotification = (msg: string) => {
    setStatusNotification(msg);
    setTimeout(() => setStatusNotification(null), 3000);
  };

  // Reset demo dataset
  const handleResetSeed = async () => {
    setIsResetting(true);
    try {
      const res = await fetch('/api/seed', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        await fetchData();
        showNotification('✓ Demo dataset successfully reset!');
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.8 } });
      }
    } catch (err) {
      console.error('Error resetting seed:', err);
    } finally {
      setIsResetting(false);
    }
  };

  // Optimistic Issue Update
  const handleUpdateIssue = async (
    id: string,
    updates: Partial<Pick<Issue, 'status' | 'priority' | 'severity' | 'assigneeId'>>
  ) => {
    // 1. Optimistic local state update
    setIssues((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        const assignee =
          updates.assigneeId !== undefined
            ? updates.assigneeId
              ? users.find((u) => u.id === updates.assigneeId)
              : undefined
            : i.assignee;
        return { ...i, ...updates, assignee, updatedAt: new Date().toISOString() };
      })
    );

    if (selectedDetailIssue && selectedDetailIssue.id === id) {
      const assignee =
        updates.assigneeId !== undefined
          ? updates.assigneeId
            ? users.find((u) => u.id === updates.assigneeId)
            : undefined
          : selectedDetailIssue.assignee;
      setSelectedDetailIssue((prev) =>
        prev ? { ...prev, ...updates, assignee, updatedAt: new Date().toISOString() } : null
      );
    }

    // 2. Server PATCH request
    try {
      const res = await fetch(`/api/issues/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const data = await res.json();
      if (!data.success) {
        await fetchData(); // Revert on failure
      }
    } catch (err) {
      console.error('Error updating issue:', err);
      await fetchData();
    }
  };

  // Live Voting Toggle
  const handleToggleVote = async (issueId: string) => {
    if (!currentUser) return;

    // Optimistic vote toggle
    setIssues((prev) =>
      prev.map((i) => {
        if (i.id !== issueId) return i;
        const isNowVoted = !i.hasVoted;
        return {
          ...i,
          hasVoted: isNowVoted,
          votesCount: isNowVoted ? i.votesCount + 1 : Math.max(0, i.votesCount - 1),
        };
      })
    );

    if (selectedDetailIssue && selectedDetailIssue.id === issueId) {
      const isNowVoted = !selectedDetailIssue.hasVoted;
      setSelectedDetailIssue((prev) =>
        prev
          ? {
              ...prev,
              hasVoted: isNowVoted,
              votesCount: isNowVoted ? prev.votesCount + 1 : Math.max(0, prev.votesCount - 1),
            }
          : null
      );
    }

    try {
      const res = await fetch('/api/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ issueId, userId: currentUser.id }),
      });
      const data = await res.json();
      if (!data.success) {
        await fetchData();
      }
    } catch (err) {
      console.error('Error toggling vote:', err);
      await fetchData();
    }
  };

  // Add Relationship
  const handleAddRelation = async (data: {
    issueId: string;
    relatedIssueId: string;
    relationType: RelationType;
    reason?: string;
  }) => {
    try {
      const res = await fetch('/api/relations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, confirmedByHuman: true }),
      });
      const resData = await res.json();
      if (resData.success) {
        await fetchData();
        showNotification('✓ Relationship linked and confirmed!');
      }
    } catch (err) {
      console.error('Error adding relation:', err);
    }
  };

  // Confirm Relationship
  const handleConfirmRelation = async (relationId: string) => {
    try {
      const res = await fetch('/api/relations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relationId }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchData();
        showNotification('✓ AI suggestion confirmed by human!');
        confetti({ particleCount: 30, spread: 50, origin: { y: 0.7 } });
      }
    } catch (err) {
      console.error('Error confirming relation:', err);
    }
  };

  // Delete Relationship
  const handleDeleteRelation = async (relationId: string) => {
    try {
      const res = await fetch(`/api/relations?id=${relationId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        await fetchData();
        showNotification('✓ Relationship removed.');
      }
    } catch (err) {
      console.error('Error deleting relation:', err);
    }
  };

  // Save Query
  const handleSaveQuery = async (name: string, queryJson: QueryGroup) => {
    try {
      const res = await fetch('/api/saved-queries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, queryJson }),
      });
      const data = await res.json();
      if (data.success && data.query) {
        setSavedQueries((prev) => [...prev, data.query]);
        showNotification(`✓ Named view "${name}" saved!`);
      }
    } catch (err) {
      console.error('Error saving query:', err);
    }
  };

  // Apply Query from builder
  const handleApplyQueryFromBuilder = (group: QueryGroup) => {
    setCurrentView('table');
    showNotification('Applied boolean query tree to table!');
  };

  // Sort change handler
  const handleSortChange = (field: 'votes' | 'key' | 'priority' | 'updated') => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder(field === 'votes' ? 'desc' : 'asc');
    }
  };

  // Filter & Sort Issues
  const filteredAndSortedIssues = useMemo(() => {
    const parsedFilters = parseSearchQuery(searchQuery, currentUser?.id);
    const result = filterIssues(issues, parsedFilters);

    result.sort((a, b) => {
      let comp = 0;
      if (sortField === 'votes') {
        comp = a.votesCount - b.votesCount;
      } else if (sortField === 'key') {
        const numA = parseInt(a.key.replace(/\D/g, ''), 10) || 0;
        const numB = parseInt(b.key.replace(/\D/g, ''), 10) || 0;
        comp = numA - numB;
      } else if (sortField === 'priority') {
        const priorityOrder: Record<IssuePriority, number> = {
          P1_BLOCKER: 1,
          P2_HIGH: 2,
          P3_NORMAL: 3,
          P4_LOW: 4,
          P5_TRIVIAL: 5,
        };
        comp = priorityOrder[a.priority] - priorityOrder[b.priority];
      } else if (sortField === 'updated') {
        comp = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      }

      return sortOrder === 'desc' ? -comp : comp;
    });

    return result;
  }, [issues, searchQuery, currentUser, sortField, sortOrder]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger when inside an input or textarea
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';

      if (e.key === 'Escape') {
        setIsCreateModalOpen(false);
        setIsShortcutsModalOpen(false);
        setSelectedDetailIssue(null);
        return;
      }

      if (isInput) return;

      switch (e.key.toLowerCase()) {
        case 'c':
          e.preventDefault();
          setIsCreateModalOpen(true);
          break;
        case '/':
          e.preventDefault();
          searchInputRef.current?.focus();
          break;
        case 'j':
          e.preventDefault();
          setSelectedIndex((prev) => Math.min(prev + 1, Math.max(0, filteredAndSortedIssues.length - 1)));
          break;
        case 'k':
          e.preventDefault();
          setSelectedIndex((prev) => Math.max(0, prev - 1));
          break;
        case 'a':
          e.preventDefault();
          if (filteredAndSortedIssues[selectedIndex] && currentUser) {
            handleUpdateIssue(filteredAndSortedIssues[selectedIndex].id, {
              assigneeId: currentUser.id,
            });
            showNotification(`Assigned #${filteredAndSortedIssues[selectedIndex].key} to you`);
          }
          break;
        case 'v':
          e.preventDefault();
          if (filteredAndSortedIssues[selectedIndex]) {
            handleToggleVote(filteredAndSortedIssues[selectedIndex].id);
          }
          break;
        case 'g':
          e.preventDefault();
          setCurrentView('graph');
          break;
        case 't':
          e.preventDefault();
          setCurrentView('table');
          break;
        case '?':
          e.preventDefault();
          setIsShortcutsModalOpen(true);
          break;
        case 'enter':
          if (filteredAndSortedIssues[selectedIndex]) {
            setSelectedDetailIssue(filteredAndSortedIssues[selectedIndex]);
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filteredAndSortedIssues, selectedIndex, currentUser]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-sky-500/30 selection:text-sky-200">
      {/* Top Header */}
      <Header
        currentView={currentView}
        onViewChange={setCurrentView}
        currentUser={currentUser}
        users={users}
        onUserChange={setCurrentUser}
        onOpenCreateModal={() => setIsCreateModalOpen(true)}
        onOpenShortcutsModal={() => setIsShortcutsModalOpen(true)}
        onResetSeed={handleResetSeed}
        isResetting={isResetting}
        totalIssuesCount={issues.length}
      />

      {/* Main Workspace Area */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 sm:p-6 space-y-4">
        {/* Demo Tour Guide Banner */}
        <DemoTourBanner
          onStartDemoCreate={() => setIsCreateModalOpen(true)}
          onGoToGraph={() => setCurrentView('graph')}
          onGoToTable={() => setCurrentView('table')}
        />

        {/* View Content */}
        {currentView === 'table' && (
          <div className="space-y-3">
            {/* Search & Filter Bar */}
            <SmartSearchBar
              query={searchQuery}
              onQueryChange={setSearchQuery}
              inputRef={searchInputRef}
              totalResults={filteredAndSortedIssues.length}
            />

            {/* Dense Bugzilla-Style Table */}
            <DenseIssueTable
              issues={filteredAndSortedIssues}
              users={users}
              currentUser={currentUser}
              selectedIndex={selectedIndex}
              onSelectIndex={setSelectedIndex}
              onOpenIssue={(issue) => setSelectedDetailIssue(issue as Issue)}
              onUpdateIssue={handleUpdateIssue}
              onToggleVote={handleToggleVote}
              sortField={sortField}
              sortOrder={sortOrder}
              onSortChange={handleSortChange}
            />
          </div>
        )}

        {currentView === 'graph' && (
          <BugGraphView
            onOpenIssue={(issue) => {
              const full = issues.find((i) => i.id === issue.id);
              if (full) setSelectedDetailIssue(full);
            }}
            onRefreshData={fetchData}
          />
        )}

        {currentView === 'query' && (
          <BooleanQueryBuilder
            issues={issues}
            users={users}
            savedQueries={savedQueries}
            onApplyQuery={handleApplyQueryFromBuilder}
            onSaveQuery={handleSaveQuery}
          />
        )}
      </main>

      {/* Status Toast Notification */}
      {statusNotification && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-lg bg-slate-900 border border-sky-500 text-sky-300 font-mono text-xs shadow-2xl animate-fade-in flex items-center gap-2">
          <span>{statusNotification}</span>
        </div>
      )}

      {/* Create Issue Modal with Live AI Triage Copilot */}
      <IssueCreateModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        users={users}
        labels={labels}
        currentUser={currentUser}
        onIssueCreated={(newIssue) => {
          setIssues((prev) => [newIssue, ...prev]);
          showNotification(`✓ Created issue ${newIssue.key}!`);
          confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
        }}
      />

      {/* Issue Detail Modal */}
      <IssueDetailModal
        issue={selectedDetailIssue}
        isOpen={!!selectedDetailIssue}
        onClose={() => setSelectedDetailIssue(null)}
        users={users}
        allIssues={issues}
        onUpdateIssue={handleUpdateIssue}
        onToggleVote={handleToggleVote}
        onAddRelation={handleAddRelation}
        onConfirmRelation={handleConfirmRelation}
        onDeleteRelation={handleDeleteRelation}
      />

      {/* Keyboard Shortcuts Reference Modal */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsModalOpen}
        onClose={() => setIsShortcutsModalOpen(false)}
      />
    </div>
  );
}
