import { Pool } from 'pg';
import { generateEmbeddingWithMetadata, generateEmbedding, cosineSimilarity } from '../src/lib/embeddings.ts';
import { runAITriage } from '../src/lib/ai-triage.ts';
import { getAllIssues } from '../src/lib/storage.ts';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

async function main() {
  console.log('================================================================');
  console.log('🔍 STEP 1: Verifying OPENAI_API_KEY presence & format (NO SECRETS)');
  console.log('================================================================');

  const rawKey = process.env.OPENAI_API_KEY;
  const isPresent = Boolean(rawKey && rawKey.trim().length > 0);
  const length = rawKey ? rawKey.trim().length : 0;
  const startsWithSk = rawKey ? rawKey.trim().startsWith('sk-') : false;

  console.log(`- OPENAI_API_KEY Present:     ${isPresent ? 'YES' : 'NO'}`);
  console.log(`- Key Length:                ${length} characters`);
  console.log(`- Starts with 'sk-':         ${startsWithSk ? 'YES' : 'NO'}`);

  if (!isPresent) {
    console.error('❌ FAIL: OPENAI_API_KEY is not set in process.env or .env.local');
    process.exit(1);
  }

  console.log('\n================================================================');
  console.log('📡 STEP 2: Testing direct OpenAI Embedding API Call');
  console.log('================================================================');

  const keyToUse = rawKey.trim();
  const testText = 'IssueForge defect tracking semantic vector test';

  let directStatus = 0;
  let directData = null;
  let directError = null;

  try {
    const res = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${keyToUse}`,
      },
      body: JSON.stringify({
        model: 'text-embedding-3-small',
        input: testText,
      }),
    });
    directStatus = res.status;
    if (res.ok) {
      directData = await res.json();
    } else {
      const errBody = await res.text();
      directError = `HTTP ${res.status}: ${errBody}`;
    }
  } catch (err) {
    directError = err.message;
  }

  if (directError) {
    console.error('❌ Direct OpenAI API Call Failed:');
    console.error(`- Status: ${directStatus}`);
    console.error(`- Error:  ${directError}`);
  } else {
    console.log(`✅ Direct OpenAI API Call Succeeded (HTTP ${directStatus})`);
    console.log(`- Model:      ${directData.model}`);
    console.log(`- Object:     ${directData.object}`);
    console.log(`- Dimensions: ${directData.data?.[0]?.embedding?.length}`);
    console.log(`- Usage:      Tokens: ${directData.usage?.total_tokens}`);
  }

  console.log('\n================================================================');
  console.log('🔬 STEP 3: Testing generateEmbeddingWithMetadata()');
  console.log('================================================================');

  const embRes = await generateEmbeddingWithMetadata(testText);
  console.log(`- Provider:   ${embRes.provider}`);
  console.log(`- Model:      ${embRes.model}`);
  console.log(`- Dimensions: ${embRes.dimensions}`);
  console.log(`- Sample:     [${embRes.vector.slice(0, 5).map((v) => v.toFixed(6)).join(', ')}...]`);

  const isRealOpenAI = embRes.provider === 'OpenAI Cloud API' && embRes.model === 'text-embedding-3-small' && embRes.dimensions === 1536;
  if (!isRealOpenAI) {
    console.error('❌ FAIL: generateEmbeddingWithMetadata did NOT return OpenAI Cloud API vector!');
    if (embRes.provider.includes('Dense')) {
      console.error('❌ It fell back to the Dense Vector Space Projection engine!');
    }
  } else {
    console.log('✅ PASS: Real OpenAI Cloud API embedding verified with 1536 dimensions.');
  }

  console.log('\n================================================================');
  console.log('🤖 STEP 4: Testing AI Triage Copilot with Live OpenAI API');
  console.log('================================================================');

  const triageRes = await runAITriage({
    title: 'Unexpected termination occurs while updating user profile',
    description: 'Saving user profile crashes abruptly with a fatal unhandled exception.',
  });

  console.log(`- LLM Provider:       ${triageRes.llmProvider}`);
  console.log(`- LLM Status:         ${triageRes.llmStatus}`);
  console.log(`- Suggested Priority: ${triageRes.suggestedPriority}`);
  console.log(`- Suggested Severity: ${triageRes.suggestedSeverity}`);
  console.log(`- Justification:      "${triageRes.justification}"`);
  console.log(`- Suggested Assignee: ${triageRes.suggestedAssigneeName}`);
  console.log(`- Embedding Provider: ${triageRes.embeddingProvider}`);
  console.log(`- Query Duration:     ${triageRes.queryDurationMs}ms`);

  const isLiveLLM = triageRes.llmStatus === 'LIVE_API_CALL' && triageRes.llmProvider.includes('OpenAI');
  if (!isLiveLLM) {
    console.error('❌ AI Triage LLM did NOT execute live OpenAI call! Status: ' + triageRes.llmStatus);
  } else {
    console.log('✅ PASS: AI Triage Copilot successfully used live OpenAI API.');
  }

  return { isRealOpenAI, isLiveLLM };
}

main().catch((err) => {
  console.error('Verification error:', err);
  process.exit(1);
});
