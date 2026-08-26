import { Pool } from 'pg';
import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

function getHash(vec) {
  if (!Array.isArray(vec)) return 'N/A';
  const str = vec.map(v => v.toFixed(6)).join(',');
  return crypto.createHash('md5').update(str).digest('hex');
}

function parseEmbedding(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      if (raw.startsWith('[')) {
        return JSON.parse(raw);
      }
      return raw.replace(/[{}]/g, '').split(',').map(Number);
    } catch {
      return null;
    }
  }
  return null;
}

async function runReembed() {
  console.log('================================================================');
  console.log('🔄 Re-embedding Existing Issues in Supabase with Google Gemini');
  console.log('================================================================\n');

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.error('❌ FAIL: GEMINI_API_KEY is not defined in env variables.');
    process.exit(1);
  }

  const ai = new GoogleGenAI({ apiKey });
  const client = await pool.connect();

  try {
    const issuesRes = await client.query(
      'SELECT id, key, title, description, embedding::text as raw_emb FROM issues'
    );
    const issues = issuesRes.rows;
    console.log(`Retrieved ${issues.length} issue(s) from Supabase.\n`);

    let updatedCount = 0;
    let failedCount = 0;
    let proofShown = false;

    for (const issue of issues) {
      const textToEmbed = `${issue.title} ${issue.description}`.trim();
      const oldVec = parseEmbedding(issue.raw_emb);

      let newVec = null;
      try {
        const embRes = await ai.models.embedContent({
          model: 'gemini-embedding-001',
          contents: textToEmbed.slice(0, 8000),
          config: {
            outputDimensionality: 1536,
          },
        });
        const vector = embRes.embeddings?.[0]?.values;
        if (Array.isArray(vector) && vector.length === 1536) {
          newVec = vector;
        } else {
          throw new Error('Returned vector is empty or invalid.');
        }
      } catch (err) {
        console.error(`❌ Failed to embed issue [${issue.key}]:`, err.message || err);
        failedCount++;
        continue;
      }

      // Update database
      const vecStr = `[${newVec.join(',')}]`;
      await client.query('UPDATE issues SET embedding = $1::vector WHERE id = $2', [vecStr, issue.id]);
      updatedCount++;

      // Print proof of change for the first successfully re-embedded issue
      if (!proofShown && oldVec && newVec) {
        console.log('----------------------------------------------------------------');
        console.log(`🔬 PROOF OF VECTOR CHANGE FOR ISSUE: [${issue.key}] "${issue.title}"`);
        console.log('----------------------------------------------------------------');
        console.log(`- Old Vector Sample (first 5): [${oldVec.slice(0, 5).map(n => n.toFixed(6)).join(', ')}]`);
        console.log(`- New Vector Sample (first 5): [${newVec.slice(0, 5).map(n => n.toFixed(6)).join(', ')}]`);
        console.log(`- Old Vector MD5 Checksum:     ${getHash(oldVec)}`);
        console.log(`- New Vector MD5 Checksum:     ${getHash(newVec)}`);
        
        const isChanged = getHash(oldVec) !== getHash(newVec);
        console.log(`- Vector Genuinely Changed:    ${isChanged ? '✅ YES' : '❌ NO (NO-OP detected)'}`);
        console.log('----------------------------------------------------------------\n');
        proofShown = true;
      }
    }

    console.log('================================================================');
    console.log(`Migration Complete:`);
    console.log(`- Successful Updates: ${updatedCount}/${issues.length}`);
    console.log(`- Failed Updates:     ${failedCount}/${issues.length}`);
    console.log('================================================================\n');

    if (failedCount > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Migration script failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runReembed().catch(e => {
  console.error(e);
  process.exit(1);
});
