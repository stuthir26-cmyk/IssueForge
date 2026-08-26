import { Pool } from 'pg';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function checkSupabase() {
  const countRes = await pool.query('SELECT count(*) FROM issues');
  console.log('Total issues in Supabase:', countRes.rows[0].count);

  const sampleRes = await pool.query('SELECT key, title, embedding::text as emb FROM issues LIMIT 2');
  console.log('Sample issue key:', sampleRes.rows[0]?.key);
  console.log('Embedding length (text chars):', sampleRes.rows[0]?.emb?.length);

  const funcRes = await pool.query(
    "SELECT routine_name FROM information_schema.routines WHERE routine_name = 'match_issues'"
  );
  console.log('match_issues function present:', funcRes.rows.length > 0);

  // Test match_issues with dummy 1536-d vector
  const dummyVec = '[' + new Array(1536).fill(0.01).join(',') + ']';
  const matchRes = await pool.query(
    'SELECT id, key, title, similarity FROM match_issues($1::vector, 0.0, 3, NULL)',
    [dummyVec]
  );
  console.log('match_issues RPC call returned rows:', matchRes.rows.length);
  matchRes.rows.forEach((r) => {
    console.log(`- [${r.key}] ${r.title} (similarity: ${r.similarity})`);
  });

  await pool.end();
}

checkSupabase().catch((e) => {
  console.error('DB Error:', e.message);
  process.exit(1);
});
