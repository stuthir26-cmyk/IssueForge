import fs from 'fs';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

const url = process.env.DATABASE_URL;
console.log('URL length:', url?.length);
console.log('Starts with:', url?.slice(0, 15));
console.log('Ends with:', url?.slice(-15));
console.log('Contains spaces:', url?.includes(' '));
console.log('Contains newlines:', url?.includes('\n'));
console.log('Contains quotes:', url?.includes('"') || url?.includes("'"));

try {
  const parsed = new URL(url);
  console.log('URL parsed successfully!');
  console.log('Protocol:', parsed.protocol);
  console.log('Username:', parsed.username);
  console.log('Host:', parsed.host);
  console.log('Port:', parsed.port);
  console.log('Pathname:', parsed.pathname);
  console.log('Search:', parsed.search);
} catch (err) {
  console.log('URL parse error:', err.message);
  // Check where it might have failed
  const atCount = (url.match(/@/g) || []).length;
  console.log('Number of @ characters:', atCount);
  const colonCount = (url.match(/:/g) || []).length;
  console.log('Number of : characters:', colonCount);
}
