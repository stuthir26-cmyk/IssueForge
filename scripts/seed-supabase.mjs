import { Pool } from 'pg';
import fs from 'fs';
import {
  SEED_ISSUES_RAW,
  SEED_LABELS,
  SEED_RELATIONS_RAW,
  SEED_SAVED_QUERIES,
  SEED_USERS,
} from '../src/lib/seed-data.ts';
import { generateEmbedding } from '../src/lib/embeddings.ts';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function seedDatabase() {
  console.log('================================================================');
  console.log('🌱 Seeding Live Supabase PostgreSQL Database');
  console.log('================================================================\n');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Clear existing rows in reverse dependency order
    console.log('1. Clearing existing rows...');
    await client.query('DELETE FROM issue_relations');
    await client.query('DELETE FROM issue_labels');
    await client.query('DELETE FROM votes');
    await client.query('DELETE FROM issues');
    await client.query('DELETE FROM labels');
    await client.query('DELETE FROM users');
    await client.query('DELETE FROM saved_queries');

    // 2. Insert Users
    console.log(`2. Inserting ${SEED_USERS.length} users...`);
    for (const u of SEED_USERS) {
      await client.query(
        `INSERT INTO users (id, name, email, avatar_url, role)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email`,
        [u.id, u.name, u.email, u.avatarUrl || null, u.role]
      );
    }

    // 3. Insert Labels
    console.log(`3. Inserting ${SEED_LABELS.length} labels...`);
    for (const l of SEED_LABELS) {
      await client.query(
        `INSERT INTO labels (id, name, color, description)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, color = EXCLUDED.color`,
        [l.id, l.name, l.color, l.description || null]
      );
    }

    // 4. Insert Issues with 1536-d Vector Embeddings
    console.log(`4. Generating 1536-d embeddings and inserting ${SEED_ISSUES_RAW.length} issues...`);
    for (const issue of SEED_ISSUES_RAW) {
      const emb = await generateEmbedding(`${issue.title} ${issue.description}`);
      const vecStr = `[${emb.join(',')}]`;

      await client.query(
        `INSERT INTO issues (id, key, title, description, status, priority, severity, assignee_id, reporter_id, votes_count, embedding)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::vector)`,
        [
          issue.id,
          issue.key,
          issue.title,
          issue.description,
          issue.status,
          issue.priority,
          issue.severity,
          issue.assigneeId || null,
          issue.reporterId,
          issue.votesCount || 0,
          vecStr,
        ]
      );

      // Junction issue_labels
      for (const labelId of issue.labels) {
        await client.query(
          `INSERT INTO issue_labels (issue_id, label_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [issue.id, labelId]
        );
      }
    }

    // 5. Insert Relations
    console.log(`5. Inserting ${SEED_RELATIONS_RAW.length} relationships...`);
    for (const r of SEED_RELATIONS_RAW) {
      await client.query(
        `INSERT INTO issue_relations (id, issue_id, related_issue_id, relation_type, confidence_score, reason, confirmed_by_human, confirmed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT DO NOTHING`,
        [
          r.id,
          r.issueId,
          r.relatedIssueId,
          r.relationType,
          r.confidenceScore ?? 1.0,
          r.reason || null,
          r.confirmedByHuman ?? false,
          r.confirmedAt ? new Date(r.confirmedAt) : null,
        ]
      );
    }

    // 6. Insert Initial Votes
    const initialVotes = [
      { issueId: 'issue_101', userId: 'user_bob' },
      { issueId: 'issue_101', userId: 'user_carol' },
      { issueId: 'issue_102', userId: 'user_alice' },
      { issueId: 'issue_102', userId: 'user_carol' },
      { issueId: 'issue_102', userId: 'user_dave' },
      { issueId: 'issue_104', userId: 'user_alice' },
      { issueId: 'issue_110', userId: 'user_bob' },
    ];
    console.log(`6. Inserting ${initialVotes.length} community votes...`);
    for (const v of initialVotes) {
      await client.query(
        `INSERT INTO votes (issue_id, user_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [v.issueId, v.userId]
      );
    }

    // 7. Insert Saved Queries
    console.log(`7. Inserting ${SEED_SAVED_QUERIES.length} saved views...`);
    for (const q of SEED_SAVED_QUERIES) {
      await client.query(
        `INSERT INTO saved_queries (id, name, description, query_json, is_preset)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT DO NOTHING`,
        [q.id, q.name, q.description || null, JSON.stringify(q.queryJson), q.isPreset ?? false]
      );
    }

    await client.query('COMMIT');
    console.log('\n🎉 Successfully seeded live Supabase database!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Seeding failed, rolled back:', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seedDatabase().catch((e) => {
  console.error(e);
  process.exit(1);
});
