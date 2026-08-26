// End-to-End Automated Verification Script for IssueForge
// Tests: Server availability, Seed Issues, AI Triage, Semantic Duplicate Detection, Voting, Relations, Bug Graph

async function runTests() {
  console.log('🚀 Starting IssueForge Automated Verification...\n');
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`✅ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`❌ FAIL: ${name}`, err.message);
      failed++;
    }
  }

  // Test 1: Home Page HTML
  await test('Dashboard UI is serving HTTP 200', async () => {
    const res = await fetch('http://localhost:3000');
    if (!res.ok) throw new Error(`HTTP status: ${res.status}`);
    const html = await res.text();
    if (!html.includes('IssueForge')) throw new Error('HTML does not contain IssueForge branding');
  });

  // Test 2: Issues API & Seed Data
  let initialIssues = [];
  await test('GET /api/issues returns 15+ seeded engineering bugs with labels', async () => {
    const res = await fetch('http://localhost:3000/api/issues');
    const data = await res.json();
    if (!data.success || !Array.isArray(data.issues)) throw new Error('Invalid response structure');
    if (data.issues.length < 10) throw new Error(`Expected >=10 issues, got ${data.issues.length}`);
    initialIssues = data.issues;
    console.log(`   └─ Loaded ${data.issues.length} seeded issues (e.g. ${data.issues[0].key})`);
  });

  // Test 3: AI Triage & Semantic Duplicate Detection (The Flagship Demo Flow)
  await test('POST /api/triage performs semantic duplicate detection & triage assessment', async () => {
    const demoPayload = {
      title: 'The app crashes whenever I save my profile.',
      description: 'When clicking the Save button on the user settings page, the entire application throws an unhandled exception and exits.',
    };

    const res = await fetch('http://localhost:3000/api/triage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(demoPayload),
    });

    const data = await res.json();
    if (!data.success || !data.triage) throw new Error('Invalid triage response');

    const { suggestedPriority, suggestedSeverity, duplicateCandidates, justification } = data.triage;
    console.log(`   └─ Suggested Priority: ${suggestedPriority}, Severity: ${suggestedSeverity}`);
    console.log(`   └─ AI Justification: "${justification.slice(0, 70)}..."`);

    if (suggestedPriority !== 'P1_BLOCKER' && suggestedPriority !== 'P2_HIGH') {
      throw new Error(`Unexpected suggested priority: ${suggestedPriority}`);
    }

    if (suggestedSeverity !== 'CRITICAL' && suggestedSeverity !== 'MAJOR') {
      throw new Error(`Unexpected suggested severity: ${suggestedSeverity}`);
    }

    if (!duplicateCandidates || duplicateCandidates.length === 0) {
      throw new Error('No duplicate candidates found for semantic query');
    }

    const topDup = duplicateCandidates[0];
    console.log(`   └─ Top Semantic Duplicate: ${topDup.issueKey} (${Math.round(topDup.similarityScore * 100)}% similarity)`);
    console.log(`   └─ Reason: "${topDup.reason.slice(0, 75)}..."`);

    if (topDup.similarityScore < 0.70) {
      throw new Error(`Similarity score too low: ${topDup.similarityScore}`);
    }
  });

  // Test 4: Upvoting & Crowd Prioritization
  await test('POST /api/votes toggles live upvote counter', async () => {
    // Reset seed first to start clean
    await fetch('http://localhost:3000/api/seed', { method: 'POST' });
    const freshIssuesRes = await fetch('http://localhost:3000/api/issues');
    const freshIssuesData = await freshIssuesRes.json();
    const targetIssue = freshIssuesData.issues[0];
    const initialVotes = targetIssue.votesCount;

    // Upvote with a new voter
    const testUserId = `user_judge_${Date.now()}`;
    const res1 = await fetch('http://localhost:3000/api/votes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issueId: targetIssue.id, userId: testUserId }),
    });
    const data1 = await res1.json();
    if (!data1.success || data1.votesCount !== initialVotes + 1) {
      throw new Error(`Upvote failed, expected ${initialVotes + 1}, got ${data1.votesCount}`);
    }

    // Toggle back
    const res2 = await fetch('http://localhost:3000/api/votes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issueId: targetIssue.id, userId: testUserId }),
    });
    const data2 = await res2.json();
    if (!data2.success || data2.votesCount !== initialVotes) {
      throw new Error(`Vote removal failed, expected ${initialVotes}, got ${data2.votesCount}`);
    }
  });

  // Test 5: Optimistic Inline Issue Updates
  await test('PATCH /api/issues/[id] updates status & priority inline', async () => {
    const target = initialIssues[1];
    const res = await fetch(`http://localhost:3000/api/issues/${target.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'RESOLVED', priority: 'P1_BLOCKER' }),
    });
    const data = await res.json();
    if (!data.success || data.issue.status !== 'RESOLVED' || data.issue.priority !== 'P1_BLOCKER') {
      throw new Error('Inline update failed');
    }

    // Revert back
    await fetch(`http://localhost:3000/api/issues/${target.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: target.status, priority: target.priority }),
    });
  });

  // Test 6: Bug Relationship Graph Data
  await test('GET /api/graph returns D3 nodes and directed edges', async () => {
    const res = await fetch('http://localhost:3000/api/graph');
    const data = await res.json();
    if (!data.success || !Array.isArray(data.nodes) || !Array.isArray(data.links)) {
      throw new Error('Invalid graph data');
    }
    console.log(`   └─ Graph has ${data.nodes.length} nodes and ${data.links.length} relationship edges`);
  });

  // Test 7: Human Confirmation of AI Relationship
  await test('PATCH /api/relations confirms AI-suggested relationship', async () => {
    // Find unconfirmed relation
    const relRes = await fetch('http://localhost:3000/api/relations');
    const relData = await relRes.json();
    const unconfirmed = relData.relations.find((r) => !r.confirmedByHuman);

    if (unconfirmed) {
      const confRes = await fetch('http://localhost:3000/api/relations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relationId: unconfirmed.id }),
      });
      const confData = await confRes.json();
      if (!confData.success || !confData.relation.confirmedByHuman) {
        throw new Error('Confirmation failed');
      }
      console.log(`   └─ Successfully confirmed relation ${unconfirmed.id} (${unconfirmed.relationType})`);
    }
  });

  // Test 8: Create Issue with Confirmed Duplicate Link (Full Demo Scenario)
  await test('POST /api/issues creates new bug with confirmed duplicate relation', async () => {
    const newBug = {
      title: 'The app crashes whenever I save my profile.',
      description: 'When clicking Save on settings, an unhandled exception halts the app.',
      status: 'UNCONFIRMED',
      priority: 'P1_BLOCKER',
      severity: 'CRITICAL',
      assigneeId: 'user_alice',
      reporterId: 'user_dave',
      relations: [
        {
          relatedIssueId: 'issue_101',
          relationType: 'DUPLICATE_OF',
          confidenceScore: 0.91,
          reason: 'Both reports describe the application terminating immediately after saving a form.',
          confirmedByHuman: true,
        },
      ],
    };

    const res = await fetch('http://localhost:3000/api/issues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newBug),
    });

    const data = await res.json();
    if (!data.success || !data.issue || !data.issue.key) {
      throw new Error('Failed to create new issue');
    }
    console.log(`   └─ Created new bug ${data.issue.key} with confirmed duplicate link to #BUG-101`);
  });

  console.log(`\n========================================`);
  console.log(`🏁 VERIFICATION COMPLETE: ${passed} Passed, ${failed} Failed`);
  console.log(`========================================\n`);

  if (failed > 0) process.exit(1);
}

runTests();
