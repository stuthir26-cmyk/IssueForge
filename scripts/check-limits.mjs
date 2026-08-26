try {
  process.loadEnvFile('.env.local');
} catch (e) {}

async function checkHeaders() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.log('No GEMINI_API_KEY found');
    return;
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: 'Hello' }] }],
    }),
  });

  console.log('HTTP Status:', res.status);
  console.log('Headers:');
  for (const [key, value] of res.headers.entries()) {
    if (key.includes('limit') || key.includes('rate') || key.includes('retry') || key.includes('quota')) {
      console.log(`- ${key}: ${value}`);
    }
  }
}

checkHeaders().catch(console.error);
