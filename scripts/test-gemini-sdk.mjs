import { GoogleGenAI } from '@google/genai';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

async function testSDK() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  console.log('GEMINI_API_KEY present:', Boolean(apiKey));
  
  const ai = new GoogleGenAI({ apiKey });
  
  console.log('--- Testing Models List ---');
  try {
    const listRes = await ai.models.list();
    console.log('Total models listed:');
    for await (const m of listRes) {
      if (m.name.includes('embed') || m.name.includes('flash')) {
        console.log(`- ${m.name} (${m.displayName || ''})`);
      }
    }
  } catch (err) {
    console.error('models.list error:', err.message);
  }

  console.log('\n--- Testing Embed Content: gemini-embedding-001 ---');
  try {
    const embRes = await ai.models.embedContent({
      model: 'gemini-embedding-001',
      contents: 'IssueForge bug triage semantic embedding test',
      config: {
        outputDimensionality: 1536,
      },
    });
    console.log('gemini-embedding-001 result:');
    console.log('- embedding values count:', embRes.embedding?.values?.length);
    console.log('- sample values:', embRes.embedding?.values?.slice(0, 5));
  } catch (err) {
    console.error('gemini-embedding-001 error:', err.message);
  }

  console.log('\n--- Testing Embed Content: text-embedding-004 fallback test ---');
  try {
    const embRes2 = await ai.models.embedContent({
      model: 'text-embedding-004',
      contents: 'IssueForge bug triage semantic embedding test',
      config: {
        outputDimensionality: 1536,
      },
    });
    console.log('text-embedding-004 result:');
    console.log('- embedding values count:', embRes2.embedding?.values?.length);
  } catch (err) {
    console.error('text-embedding-004 error:', err.message);
  }

  console.log('\n--- Testing Content Generation: gemini-2.5-flash ---');
  try {
    const chatRes = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: 'Return a JSON with {"status": "ok", "model": "gemini-2.5-flash"}',
      config: {
        responseMimeType: 'application/json',
      },
    });
    console.log('gemini-2.5-flash response:', chatRes.text);
  } catch (err) {
    console.error('gemini-2.5-flash error:', err.message);
  }

  console.log('\n--- Testing Content Generation: gemini-1.5-flash test ---');
  try {
    const chatRes15 = await ai.models.generateContent({
      model: 'gemini-1.5-flash',
      contents: 'Return a JSON with {"status": "ok", "model": "gemini-1.5-flash"}',
      config: {
        responseMimeType: 'application/json',
      },
    });
    console.log('gemini-1.5-flash response:', chatRes15.text);
  } catch (err) {
    console.error('gemini-1.5-flash error:', err.message);
  }
}

testSDK().catch(e => console.error('SDK test failure:', e));
