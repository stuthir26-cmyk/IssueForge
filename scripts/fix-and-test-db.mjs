import fs from 'fs';
import { Pool } from 'pg';

let envContent = fs.readFileSync('.env.local', 'utf-8');

// Extract project ref
const refMatch = envContent.match(/https:\/\/([a-z0-9]+)\.supabase\.co/);
if (!refMatch) {
  console.error('Could not find project ref');
  process.exit(1);
}
const projectRef = refMatch[1];
console.log('Target projectRef:', projectRef);

// Fix postgres username in connection strings
// e.g. postgres.[https://kwatxcvgocrrqcurpwra.supabase.co] -> postgres.kwatxcvgocrrqcurpwra
// or postgres.[kwatxcvgocrrqcurpwra] -> postgres.kwatxcvgocrrqcurpwra
envContent = envContent.replace(
  /postgresql:\/\/postgres\.\[https?:\/\/[a-z0-9.]*\]/g,
  `postgresql://postgres.${projectRef}`
);
envContent = envContent.replace(
  /postgresql:\/\/postgres\.\[[a-z0-9]*\]/g,
  `postgresql://postgres.${projectRef}`
);

// If password has brackets like :[MyPass]@ -> :MyPass@
envContent = envContent.replace(/:\[([^\]]+)\]@/g, ':$1@');

// Write back cleaned .env.local
fs.writeFileSync('.env.local', envContent, 'utf-8');
console.log('✅ Cleaned up .env.local connection string formatting');

// Now reload env and test
delete process.env.DATABASE_URL;
delete process.env.DIRECT_URL;
process.loadEnvFile('.env.local');

const dbUrl = process.env.DATABASE_URL;
console.log('Testing DATABASE_URL...');

const pool = new Pool({
  connectionString: dbUrl,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 10000,
});

try {
  const res = await pool.query('SELECT NOW() as db_time, current_database() as db_name, version() as db_version');
  console.log('🎉 PostgreSQL connected successfully!');
  console.log('DB Name:', res.rows[0].db_name);
  console.log('DB Time:', res.rows[0].db_time);
  console.log('Version:', res.rows[0].db_version.split(' ')[0], res.rows[0].db_version.split(' ')[1]);
} catch (err) {
  console.error('❌ Connection error:', err.message);
} finally {
  await pool.end();
}
