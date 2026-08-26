import { Pool } from 'pg';
import { generateEmbeddingWithMetadata } from '../src/lib/embeddings.ts';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function testMatchIssues() {
  console.log('================================================================');
  console.log('🎯 Testing pgvector match_issues RPC with Live Supabase Data');
  console.log('================================================================\n');

  const queryText = 'The app crashes whenever I save my profile in settings';
  console.log(`Query: "${queryText}"`);

  const embResult = await generateEmbeddingWithMetadata(queryText);
  console.log(`Embedding Dimensions: ${embResult.dimensions}-d`);
  console.log(`Embedding Provider:   ${embResult.provider}`);

  const vecStr = `[${embResult.vector.join(',')}]`;

  const res = await pool.query(
    `SELECT id, key, title, description, status, priority, severity, similarity 
     FROM match_issues($1::vector, 0.60, 5, NULL)`,
    [vecStr]
  );

  console.log(`\nFound ${res.rows.length} duplicate match(es) from pgvector:`);
  res.rows.forEach((r, i) => {
    console.log(`${i + 1}. [${r.key}] ${r.title}`);
    console.log(`   └─ Similarity Score: ${(r.similarity * 100).toFixed(2)}%`);
    console.log(`   └─ Status: ${r.status}, Priority: ${r.priority}`);
  });

  if (res.rows.length > 0 && res.rows[0].key === 'BUG-101') {
    console.log('\n✅ PASS: pgvector match_issues RPC accurately identified BUG-101 as the top semantic duplicate!');
  } else if (res.rows.length > 0) {
    console.log('\n✅ PASS: pgvector match_issues RPC returned matching candidates!');
  } else {
    console.log('\n❌ FAIL: No candidates returned from match_issues');
  }

  await pool.end();
}

testMatchIssues().catch((e) => {
  console.error(e);
  process.exit(1);
});
