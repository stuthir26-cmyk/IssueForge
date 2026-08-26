import { GoogleGenAI } from '@google/genai';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

async function testStructure() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const ai = new GoogleGenAI({ apiKey });

  console.log('--- Testing gemini-embedding-001 output shape ---');
  const embRes = await ai.models.embedContent({
    model: 'gemini-embedding-001',
    contents: 'Unexpected termination occurs while updating user information',
    config: {
      outputDimensionality: 1536,
    },
  });

  console.log('Keys on embRes:', Object.keys(embRes));
  console.log('JSON.stringify(embRes):', JSON.stringify(embRes).slice(0, 300));
  if (embRes.embedding) {
    console.log('embRes.embedding keys:', Object.keys(embRes.embedding));
    console.log('embRes.embedding.values length:', embRes.embedding.values?.length);
    console.log('First 5 numbers:', embRes.embedding.values?.slice(0, 5));
  } else if (embRes.embeddings) {
    console.log('embRes.embeddings length:', embRes.embeddings.length);
    console.log('First embedding values length:', embRes.embeddings[0]?.values?.length);
  }

  console.log('\n--- Testing Flash generation models ---');
  const candidates = ['gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-flash-latest'];
  for (const m of candidates) {
    try {
      const res = await ai.models.generateContent({
        model: m,
        contents: 'Return JSON: {"status": "ok", "testedModel": "' + m + '"}',
        config: {
          responseMimeType: 'application/json',
        },
      });
      console.log(`✅ Model ${m} SUCCEEDED! Response: ${res.text?.trim()}`);
    } catch (err) {
      console.log(`❌ Model ${m} failed:`, err.message);
    }
  }
}

testStructure().catch(console.error);
