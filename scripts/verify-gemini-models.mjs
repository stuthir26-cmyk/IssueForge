import { GoogleGenAI } from '@google/genai';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

async function runVerification() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.error('❌ GEMINI_API_KEY is missing in env!');
    process.exit(1);
  }
  const ai = new GoogleGenAI({ apiKey });

  console.log('--- Checking available Gemini models via models.list() ---');
  const availableModels = [];
  try {
    const listRes = await ai.models.list();
    for await (const m of listRes) {
      availableModels.push(m.name);
    }
    console.log('All available models:');
    availableModels.forEach(name => console.log(`- ${name}`));
  } catch (err) {
    console.error('Failed to list models:', err.message);
    process.exit(1);
  }

  // 1. Verify gemini-embedding-001 is available in the list
  const isEmbedAvailable = availableModels.some(n => n.endsWith('gemini-embedding-001'));
  console.log(`\ngemini-embedding-001 is available in model list: ${isEmbedAvailable ? 'YES' : 'NO'}`);

  // 2. Verify gemini-embedding-001 returns exactly 1536 dimensions
  console.log('\n--- Verifying gemini-embedding-001 dimension output ---');
  let embStatus = 'UNKNOWN';
  let embDim = 0;
  try {
    const embRes = await ai.models.embedContent({
      model: 'gemini-embedding-001',
      contents: 'IssueForge model verification test text',
      config: {
        outputDimensionality: 1536
      }
    });
    // Check HTTP status code (sdkHttpResponse is available in GenAI SDK response object)
    const status = embRes.sdkHttpResponse?.status;
    embStatus = `HTTP ${status || 200}`;
    const values = embRes.embeddings?.[0]?.values;
    if (Array.isArray(values)) {
      embDim = values.length;
    }
    console.log(`embedding API status: ${embStatus}`);
    console.log(`embedding dimensionality: ${embDim}`);
  } catch (err) {
    console.error('Embedding request failed:', err.message);
  }

  // 3. Verify selected Flash triage models
  console.log('\n--- Verifying Flash models content generation ---');
  const flashModels = ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.7-flash', 'gemini-flash-latest'];
  for (const model of flashModels) {
    try {
      const res = await ai.models.generateContent({
        model: model,
        contents: 'Test prompt: respond with {"status": "ok"} in JSON',
        config: {
          responseMimeType: 'application/json'
        }
      });
      const status = res.sdkHttpResponse?.status || 200;
      console.log(`- ${model}: SUCCESS (HTTP ${status})`);
      console.log(`  Response: ${res.text?.trim()}`);
    } catch (err) {
      console.log(`- ${model}: FAIL - ${err.message}`);
    }
  }
}

runVerification().catch(err => {
  console.error('Verification error:', err);
  process.exit(1);
});
