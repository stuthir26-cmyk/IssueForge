try {
  process.loadEnvFile('.env.local');
} catch (e) {}

import { generateEmbeddingWithMetadata, cosineSimilarity } from './src/lib/embeddings.ts';
import { getAllIssues } from './src/lib/storage.ts';

async function runNegativeTests() {
  console.log('================================================================');
  console.log('🧪 NEGATIVE TEST PASS: Verifying Unrelated Phrases Do Not Match');
  console.log('================================================================\n');

  const negativeCases = [
    {
      name: 'Case 1: UI footer copyright text wrapping glitch',
      title: 'Footer copyright text wraps into two lines on mobile screens',
      description: 'The text in the footer is wrapping awkwardly on iPhone 14 screens in portrait mode.',
    },
    {
      name: 'Case 2: Email template spelling typo',
      title: 'Typo in welcome onboarding email template subject line',
      description: 'The welcome email sent to newly registered users contains a grammatical spelling mistake in the header.',
    },
    {
      name: 'Case 3: Slow loading marketing image asset',
      title: 'Hero banner asset is uncompressed and takes 4 seconds to load over 3G',
      description: 'The marketing team uploaded a 12MB PNG to the homepage hero section causing high latency on cellular connections.',
    },
  ];

  const allIssues = await getAllIssues();
  const openIssues = allIssues.filter((i) => i.status !== 'CLOSED' && i.status !== 'VERIFIED');

  let allPassed = true;

  for (const tc of negativeCases) {
    console.log(`🔍 Testing: ${tc.name}`);
    console.log(`   Title: "${tc.title}"`);
    console.log(`   Desc:  "${tc.description}"`);

    const emb = await generateEmbeddingWithMetadata(`${tc.title} ${tc.description}`);
    const results = [];

    for (const issue of openIssues) {
      if (!issue.embedding || issue.embedding.length === 0) continue;
      const sim = cosineSimilarity(emb.vector, issue.embedding);
      results.push({ key: issue.key, title: issue.title, similarity: sim });
    }

    results.sort((a, b) => b.similarity - a.similarity);
    const top = results[0];

    console.log(`   Top Candidate: [${top?.key}] "${top?.title}"`);
    console.log(`   Top Similarity Score: ${(top?.similarity * 100).toFixed(2)}% (raw: ${top?.similarity.toFixed(6)})`);

    // Must be below duplicate threshold (0.65)
    if (top && top.similarity >= 0.65) {
      console.log(`   ❌ FAILED: Similarity ${(top.similarity * 100).toFixed(2)}% is too high for unrelated content!\n`);
      allPassed = false;
    } else {
      console.log(`   ✅ PASSED: Correctly identified as non-duplicate (<65% threshold)\n`);
    }
  }

  console.log('================================================================');
  if (allPassed) {
    console.log('🎉 ALL NEGATIVE TESTS PASSED: Zero False Positives!');
    process.exit(0);
  } else {
    console.log('❌ SOME NEGATIVE TESTS FAILED');
    process.exit(1);
  }
  console.log('================================================================\n');
}

runNegativeTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
