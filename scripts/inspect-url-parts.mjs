import fs from 'fs';

const envContent = fs.readFileSync('.env.local', 'utf-8');
const lines = envContent.split('\n');

for (const line of lines) {
  if (line.startsWith('DATABASE_URL=') || line.startsWith('DIRECT_URL=')) {
    const key = line.split('=')[0];
    const val = line.slice(key.length + 1).trim().replace(/^"|"$/g, '');
    
    // Mask password
    const atIdx = val.lastIndexOf('@');
    const colonIdx = val.indexOf(':', 13); // after postgresql://
    
    const user = val.slice(0, colonIdx);
    const host = val.slice(atIdx + 1);
    console.log(`Key: ${key}`);
    console.log(`  User part: "${user}"`);
    console.log(`  Host part: "${host}"`);
  }
}
