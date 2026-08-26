import { Pool } from 'pg';
import { generateEmbeddingWithMetadata } from '../src/lib/embeddings.ts';
import { runAITriage } from '../src/lib/ai-triage.ts';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function main() {
  console.log('================================================================');
  console.log('🔍 STEP 1: Verifying GEMINI_API_KEY Presence & Format');
  console.log('================================================================');

  const rawKey = process.env.GEMINI_API_KEY;
  const isPresent = Boolean(rawKey && rawKey.trim().length > 0);
  const length = rawKey ? rawKey.trim().length : 0;

  console.log(`- GEMINI_API_KEY Present:      ${isPresent ? 'YES' : 'NO'}`);
  console.log(`- Key Length:                 ${length} characters`);

  if (!isPresent) {
    console.error('❌ FAIL: GEMINI_API_KEY is not defined in env.');
    process.exit(1);
  }

  console.log('\n================================================================');
  console.log('📡 STEP 2: Calling Live Gemini Embedding API');
  console.log('================================================================');

  const testText = 'IssueForge bug triage semantic embedding test';
  const embRes = await generateEmbeddingWithMetadata(testText);

  console.log(`- Provider:   ${embRes.provider}`);
  console.log(`- Model:      ${embRes.model}`);
  console.log(`- Dimensions: ${embRes.dimensions}`);
  console.log(`- Sample:     [${embRes.vector.slice(0, 5).map(v => v.toFixed(6)).join(', ')}...]`);

  const isRealGemini = embRes.provider === 'Google Gemini API' && embRes.model === 'gemini-embedding-001' && embRes.dimensions === 1536;
  if (!isRealGemini) {
    console.error('❌ FAIL: Real Gemini embedding was NOT returned (provider fallback used).');
    process.exit(1);
  } else {
    console.log('✅ PASS: Real Google Gemini embedding generated successfully.');
  }

  console.log('\n================================================================');
  console.log('🤖 STEP 3: Calling Live Gemini Flash Triage API');
  console.log('================================================================');

  const triageRes = await runAITriage({
    title: 'Unexpected termination occurs while updating user profile settings',
    description: 'When saving user profile form edits, the application halts abruptly with a fatal termination error.',
  });

  console.log(`- LLM Provider:       ${triageRes.llmProvider}`);
  console.log(`- LLM Status:         ${triageRes.llmStatus}`);
  console.log(`- Suggested Priority: ${triageRes.suggestedPriority}`);
  console.log(`- Suggested Severity: ${triageRes.suggestedSeverity}`);
  console.log(`- Justification:      "${triageRes.justification}"`);
  console.log(`- Suggested Assignee: ${triageRes.suggestedAssigneeName}`);
  console.log(`- Component Domain:   ${triageRes.componentDomain}`);
  console.log(`- Query Duration:     ${triageRes.queryDurationMs}ms`);

  const isRealTriage = triageRes.llmStatus === 'LIVE_API_CALL' && triageRes.llmProvider.includes('Gemini');
  if (!isRealTriage) {
    console.error('❌ FAIL: Real Gemini Triage was NOT executed (fallback used). Status: ' + triageRes.llmStatus);
    process.exit(1);
  } else {
    console.log('✅ PASS: Real Google Gemini Triage executed successfully.');
  }

  console.log('\n================================================================');
  console.log('🎯 STEP 4: Verifying match_issues() RPC with live Supabase');
  console.log('================================================================');

  const vecStr = `[${embRes.vector.join(',')}]`;
  const dbRes = await pool.query(
    'SELECT id, key, title, similarity FROM match_issues($1::vector, 0.50, 3, NULL)',
    [vecStr]
  );

  console.log(`match_issues() returned ${dbRes.rows.length} duplicate matches:`);
  dbRes.rows.forEach((r, i) => {
    console.log(`${i + 1}. [${r.key}] ${r.title} (similarity: ${(r.similarity * 100).toFixed(2)}%)`);
  });

  if (dbRes.rows.length > 0) {
    console.log('✅ PASS: match_issues() successfully ran using real Gemini vector.');
  } else {
    console.error('❌ FAIL: match_issues() returned zero rows.');
    process.exit(1);
  }

  await pool.end();
  console.log('\n🎉 ALL LIVE GEMINI PIPELINE VERIFICATIONS PASSED SUCCESSFULLY!');
}

main().catch(err => {
  console.error('❌ Verification script failed:', err);
  process.exit(1);
});
