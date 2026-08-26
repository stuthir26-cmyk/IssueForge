import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';

// Load .env.local
try {
  if (fs.existsSync('.env.local')) {
    process.loadEnvFile('.env.local');
  } else if (fs.existsSync('.env')) {
    process.loadEnvFile('.env');
  }
} catch (e) {
  console.warn('Could not loadEnvFile:', e.message);
}

function mask(val) {
  if (!val) return '[NOT SET]';
  if (val.length < 8) return `[SET (len: ${val.length})]`;
  return `[SET: ${val.slice(0, 3)}...${val.slice(-3)} (len: ${val.length})]`;
}

async function verify() {
  console.log('================================================================');
  console.log('🔍 STEP 1: Verify Environment Variables (Masked)');
  console.log('================================================================');

  const requiredVars = [
    'DATABASE_URL',
    'DIRECT_URL',
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
  ];

  const optionalVars = ['OPENAI_API_KEY', 'GEMINI_API_KEY', 'SEMANTIC_SIMILARITY_THRESHOLD'];

  let allReqVarsPresent = true;
  for (const v of requiredVars) {
    const val = process.env[v];
    const isPresent = !!val && !val.includes('[YOUR-');
    console.log(`  ${isPresent ? '✅' : '❌'} ${v}: ${mask(val)}`);
    if (!isPresent) allReqVarsPresent = false;
  }

  for (const v of optionalVars) {
    const val = process.env[v];
    const isPresent = !!val && !val.includes('[YOUR-');
    console.log(`  ${isPresent ? 'ℹ️' : '⚪'} ${v}: ${mask(val)}`);
  }

  console.log('\n================================================================');
  console.log('🐘 STEP 2: Test Supabase Database Connection');
  console.log('================================================================');

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl || dbUrl.includes('[YOUR-')) {
    console.error('❌ DATABASE_URL is not configured properly in .env.local');
    return;
  }

  const pool = new Pool({
    connectionString: dbUrl,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
  });

  try {
    const res = await pool.query('SELECT NOW() as db_time, current_database() as db_name, version() as db_version');
    console.log('✅ Connected to PostgreSQL database successfully!');
    console.log(`   Database Name: ${res.rows[0].db_name}`);
    console.log(`   Server Time:   ${res.rows[0].db_time}`);
    console.log(`   Version:       ${res.rows[0].db_version.split(' ')[0]} ${res.rows[0].db_version.split(' ')[1]}`);
  } catch (err) {
    console.error('❌ PostgreSQL connection failed:', err.message);
    await pool.end();
    return;
  }

  console.log('\n================================================================');
  console.log('📐 STEP 3: Verify pgvector & match_issues RPC in Supabase');
  console.log('================================================================');

  try {
    const extRes = await pool.query("SELECT extname, extversion FROM pg_extension WHERE extname = 'vector'");
    if (extRes.rows.length > 0) {
      console.log(`✅ pgvector extension is enabled! Version: ${extRes.rows[0].extversion}`);
    } else {
      console.warn('⚠️ pgvector extension NOT found in pg_extension table');
    }

    // Check tables
    const tableRes = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);
    const tables = tableRes.rows.map((r) => r.table_name);
    console.log(`✅ Supabase Public Tables (${tables.length}): ${tables.join(', ')}`);

    // Check match_issues function
    const fnRes = await pool.query(`
      SELECT routine_name 
      FROM information_schema.routines 
      WHERE routine_schema = 'public' AND routine_name = 'match_issues';
    `);
    if (fnRes.rows.length > 0) {
      console.log('✅ match_issues RPC function exists in public schema!');

      // Test match_issues function execution with 1536-d zero vector
      const testVec = `[${new Array(1536).fill(0.001).join(',')}]`;
      const rpcTest = await pool.query(
        `SELECT * FROM match_issues($1::vector, 0.0, 5, NULL)`,
        [testVec]
      );
      console.log(`✅ match_issues RPC executed successfully! Returned ${rpcTest.rows.length} row(s).`);
    } else {
      console.warn('⚠️ match_issues RPC function NOT found in routines table');
    }
  } catch (err) {
    console.error('❌ pgvector / RPC verification failed:', err.message);
  }

  console.log('\n================================================================');
  console.log('🧠 STEP 4: Verify Google Gemini / AI Embedding Pipeline');
  console.log('================================================================');

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey && geminiKey.trim().length > 0) {
    try {
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const embRes = await ai.models.embedContent({
        model: 'gemini-embedding-001',
        contents: 'IssueForge automated verification: test embedding pipeline',
        config: {
          outputDimensionality: 1536,
        },
      });

      const vector = embRes.embeddings?.[0]?.values;
      if (Array.isArray(vector) && vector.length === 1536) {
        console.log(`✅ Google Gemini gemini-embedding-001 API call SUCCESS!`);
        console.log(`   Dimensions: ${vector.length}-d float vector`);
        console.log(`   Sample:     [${vector.slice(0, 3).map((n) => n.toFixed(5)).join(', ')}...]`);
      } else {
        console.warn(`❌ Google Gemini API returned invalid vector.`);
      }
    } catch (err: any) {
      console.error('❌ Google Gemini API call failed:', err.message || err);
    }
  } else {
    console.log('⚪ GEMINI_API_KEY is not set or using placeholder.');
  }

  await pool.end();
  console.log('\n================================================================');
  console.log('🏁 Verification script completed.');
  console.log('================================================================\n');
}

verify().catch((e) => {
  console.error('Fatal verification error:', e);
});
