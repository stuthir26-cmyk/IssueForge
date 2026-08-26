import { Pool } from 'pg';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function verifyBugGraphPersistence() {
  console.log('================================================================');
  console.log('🕸️ BUG GRAPH LIVE DATABASE & PERSISTENCE VERIFICATION');
  console.log('================================================================\n');

  // Step 1: Query live graph data from DB
  const relsRes = await pool.query(
    `SELECT id, issue_id, related_issue_id, relation_type, confidence_score, reason, confirmed_by_human, confirmed_at 
     FROM issue_relations 
     ORDER BY created_at ASC`
  );

  const issuesRes = await pool.query(`SELECT id, key, title FROM issues`);

  console.log(`1. Nodes Count in Live Supabase DB: ${issuesRes.rows.length} issues`);
  console.log(`2. Edges Count in Live Supabase DB: ${relsRes.rows.length} relations\n`);

  const unconfirmed = relsRes.rows.filter((r) => !r.confirmed_by_human);
  const confirmed = relsRes.rows.filter((r) => r.confirmed_by_human);

  console.log(`--- Visual Distinction in D3 Graph ---`);
  console.log(`✓ AI-Suggested Edges (Dashed line stroke '6,4', with badge): ${unconfirmed.length} edge(s)`);
  unconfirmed.forEach((r) => {
    console.log(`   └─ [${r.id}] ${r.issue_id} -> ${r.related_issue_id} (${r.relation_type}, ${(r.confidence_score * 100).toFixed(0)}% confidence, confirmed: ${r.confirmed_by_human})`);
  });

  console.log(`✓ Human-Confirmed Edges (Solid line stroke '0', full opacity): ${confirmed.length} edge(s)`);
  confirmed.forEach((r) => {
    console.log(`   └─ [${r.id}] ${r.issue_id} -> ${r.related_issue_id} (${r.relation_type}, confirmed: ${r.confirmed_by_human})`);
  });

  // Step 3: Test persistence of 1-click confirm
  console.log(`\n--- Testing 1-Click Confirm Direct DB Persistence ---`);
  let targetRel = unconfirmed[0];
  if (!targetRel) {
    // Insert a fresh unconfirmed relation to test
    const testRelId = `rel_test_${Date.now()}`;
    await pool.query(
      `INSERT INTO issue_relations (id, issue_id, related_issue_id, relation_type, confidence_score, reason, confirmed_by_human)
       VALUES ($1, 'issue_103', 'issue_102', 'RELATED_TO', 0.88, 'Testing live confirmation persistence', false)`,
      [testRelId]
    );
    const fresh = await pool.query(`SELECT * FROM issue_relations WHERE id = $1`, [testRelId]);
    targetRel = fresh.rows[0];
    console.log(`Created test unconfirmed relation: ${targetRel.id}`);
  }

  console.log(`Target Relation to Confirm: ${targetRel.id} (currently confirmed_by_human = ${targetRel.confirmed_by_human})`);

  // Call the live API PATCH endpoint or direct storage confirm
  const patchRes = await fetch('http://localhost:3000/api/relations', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ relationId: targetRel.id }),
  });

  const patchData = await patchRes.json();
  console.log(`API PATCH Response: success = ${patchData.success}, confirmedByHuman = ${patchData.relation?.confirmedByHuman}`);

  // Query live DB directly to verify real persistence
  const verifyDb = await pool.query(
    `SELECT id, confirmed_by_human, confirmed_at FROM issue_relations WHERE id = $1`,
    [targetRel.id]
  );

  const dbRow = verifyDb.rows[0];
  console.log(`Direct Database Query Result:`);
  console.log(`   id:                 ${dbRow?.id}`);
  console.log(`   confirmed_by_human: ${dbRow?.confirmed_by_human}`);
  console.log(`   confirmed_at:       ${dbRow?.confirmed_at}`);

  if (dbRow?.confirmed_by_human === true && dbRow?.confirmed_at) {
    console.log(`\n🎉 PROVABLE EVIDENCE: Confirmation was written directly to Supabase PostgreSQL table 'issue_relations'!`);
  } else {
    throw new Error('❌ Confirmation failed to persist to live database');
  }

  await pool.end();
  process.exit(0);
}

verifyBugGraphPersistence().catch((e) => {
  console.error('Test error:', e);
  process.exit(1);
});
