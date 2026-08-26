import fs from 'fs';
import { Pool } from 'pg';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

const rawUrl = process.env.DATABASE_URL;
console.log('Raw URL starts:', rawUrl?.slice(0, 20));

function parseAndFixPostgresUrl(connStr) {
  if (!connStr) return connStr;
  
  // Format: postgresql://USER:PASSWORD@HOST:PORT/DB?QUERY
  // or postgres://USER:PASSWORD@HOST:PORT/DB?QUERY
  const prefixMatch = connStr.match(/^(postgres(?:ql)?:\/\/)(.*)$/);
  if (!prefixMatch) return connStr;
  
  const scheme = prefixMatch[1];
  const rest = prefixMatch[2];
  
  const lastAtIndex = rest.lastIndexOf('@');
  if (lastAtIndex === -1) return connStr;
  
  const userPassPart = rest.slice(0, lastAtIndex);
  const hostPortDbPart = rest.slice(lastAtIndex + 1);
  
  const firstColonIndex = userPassPart.indexOf(':');
  if (firstColonIndex === -1) return connStr;
  
  const user = userPassPart.slice(0, firstColonIndex);
  let pass = userPassPart.slice(firstColonIndex + 1);
  
  // If pass is already percent-encoded, decoding then re-encoding avoids double encoding
  try {
    pass = decodeURIComponent(pass);
  } catch {}
  
  const encodedPass = encodeURIComponent(pass);
  return `${scheme}${user}:${encodedPass}@${hostPortDbPart}`;
}

const fixedUrl = parseAndFixPostgresUrl(rawUrl);

try {
  const parsed = new URL(fixedUrl);
  console.log('Fixed URL parsed successfully!');
  console.log('Host:', parsed.host);
  console.log('Port:', parsed.port);
  console.log('Pathname:', parsed.pathname);
  console.log('Search:', parsed.search);
} catch (err) {
  console.log('Still failed:', err.message);
}

// Test live PG connection with fixed URL
async function test() {
  const pool = new Pool({
    connectionString: fixedUrl,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
  });

  try {
    const res = await pool.query('SELECT NOW() as db_time, current_database() as db_name, version() as db_version');
    console.log('✅ Connection to PostgreSQL succeeded!');
    console.log('DB Name:', res.rows[0].db_name);
    console.log('DB Time:', res.rows[0].db_time);
  } catch (err) {
    console.error('Connection error:', err.message);
  } finally {
    await pool.end();
  }
}

test();
