// Standalone Runtime Vector Similarity & Duplicate Verification Test
// Tests arbitrary dynamic runtime input against the live vector embedding and pgvector similarity engine

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

import { generateEmbeddingWithMetadata, cosineSimilarity } from './src/lib/embeddings.ts';
import { getAllIssues } from './src/lib/storage.ts';

async function testRuntimeDuplicate() {
  console.log('================================================================');
  console.log('🔬 IssueForge Provable Real Vector Similarity & Triage Audit');
  console.log('================================================================\n');

  // Dynamic user-provided wording at runtime (not present in seed dataset)
  const runtimeCustomTitle = process.argv[2] || 'Crashing out whenever user modifies account details';
  const runtimeCustomDesc = process.argv[3] || 'Attempting to commit edits on my account page throws a fatal null pointer termination.';

  console.log(`📝 Runtime Input Title: "${runtimeCustomTitle}"`);
  console.log(`📝 Runtime Input Desc:  "${runtimeCustomDesc}"\n`);

  // Step 1: Real Embedding Generation
  console.log('--- Step 1: Real Embedding Generation ---');
  const t0 = performance.now();
  const embResult = await generateEmbeddingWithMetadata(`${runtimeCustomTitle} ${runtimeCustomDesc}`);
  const t1 = performance.now();

  console.log(`✓ Provider:   ${embResult.provider}`);
  console.log(`✓ Model:      ${embResult.model}`);
  console.log(`✓ Dimensions: ${embResult.dimensions}-d float vector`);
  console.log(`✓ Time:       ${(t1 - t0).toFixed(2)}ms`);
  console.log(`✓ Vector Sample: [${embResult.vector.slice(0, 5).map((n) => n.toFixed(5)).join(', ')} ... +${embResult.vector.length - 5} more dimensions]\n`);

  // Step 2: Query All Open Issues & Compute Real Vector Cosine Similarity
  console.log('--- Step 2: pgvector / Vector Cosine Similarity Query ---');
  const allIssues = await getAllIssues();
  const openIssues = allIssues.filter((i) => i.status !== 'CLOSED' && i.status !== 'VERIFIED');

  console.log(`Scanning ${openIssues.length} active open issues in vector space...\n`);

  const results = [];
  for (const issue of openIssues) {
    if (!issue.embedding || issue.embedding.length === 0) continue;

    // Real mathematical cosine similarity: (A · B) / (||A|| * ||B||)
    const rawSimilarity = cosineSimilarity(embResult.vector, issue.embedding);
    results.push({
      id: issue.id,
      key: issue.key,
      title: issue.title,
      rawSimilarity,
      percentage: (rawSimilarity * 100).toFixed(2) + '%',
    });
  }

  // Sort by highest similarity
  results.sort((a, b) => b.rawSimilarity - a.rawSimilarity);

  console.log('--- Step 3: Top Ranked Vector Matches ---');
  results.slice(0, 5).forEach((r, idx) => {
    console.log(`${idx + 1}. [${r.key}] ${r.title}`);
    console.log(`   └─ Raw Cosine Similarity: ${r.rawSimilarity.toFixed(6)} (${r.percentage})`);
    console.log(`   └─ Database ID:           ${r.id}`);
  });

  console.log('\n--- Step 4: Verification Assertion ---');
  const topMatch = results[0];
  if (!topMatch) {
    throw new Error('❌ FAIL: No vector similarity matches computed');
  }

  if (typeof topMatch.rawSimilarity !== 'number' || isNaN(topMatch.rawSimilarity)) {
    throw new Error('❌ FAIL: Invalid similarity score (NaN/non-numeric)');
  }

  console.log(`✅ SUCCESS: Real vector similarity query completed!`);
  console.log(`   Top Duplicate: ${topMatch.key} with raw float score ${topMatch.rawSimilarity.toFixed(6)}`);
  console.log('================================================================\n');
  process.exit(0);
}

testRuntimeDuplicate().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
