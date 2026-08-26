import dns from 'dns/promises';
import { Pool } from 'pg';
import fs from 'fs';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

const projectRef = 'kwatxcvgocrrqcurpwra';

async function findRegion() {
  console.log(`Resolving direct host db.${projectRef}.supabase.co...`);
  try {
    const addresses = await dns.lookup(`db.${projectRef}.supabase.co`);
    console.log('Direct host resolved:', addresses);
  } catch (err) {
    console.log('Direct host DNS lookup error:', err.message);
  }

  // Also check common Supabase pooler regions:
  const regions = [
    'aws-0-us-east-1',
    'aws-0-us-east-2',
    'aws-0-us-west-1',
    'aws-0-us-west-2',
    'aws-0-eu-central-1',
    'aws-0-eu-west-1',
    'aws-0-eu-west-2',
    'aws-0-eu-west-3',
    'aws-0-ap-southeast-1',
    'aws-0-ap-southeast-2',
    'aws-0-ap-northeast-1',
    'aws-0-ap-northeast-2',
    'aws-0-ap-south-1',
    'aws-0-sa-east-1',
    'aws-0-ca-central-1',
    'aws-0-me-central-1',
    'aws-0-af-south-1',
  ];

  // Extract password from .env.local
  const envContent = fs.readFileSync('.env.local', 'utf-8');
  const match = envContent.match(/postgresql:\/\/postgres\.kwatxcvgocrrqcurpwra:(.*?)@/);
  const password = match ? match[1] : '';

  // First try direct connection to db.[projectRef].supabase.co:5432
  console.log('\n--- Testing Direct Host: db.kwatxcvgocrrqcurpwra.supabase.co:5432 ---');
  const directPool = new Pool({
    host: `db.${projectRef}.supabase.co`,
    port: 5432,
    database: 'postgres',
    user: 'postgres',
    password: password,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 5000,
  });

  try {
    const res = await directPool.query('SELECT NOW() as db_time, current_database() as db_name, version() as db_version');
    console.log('🎉 DIRECT CONNECTION SUCCESS!');
    console.log('DB Name:', res.rows[0].db_name);
    console.log('DB Time:', res.rows[0].db_time);
    console.log('Version:', res.rows[0].db_version);
    await directPool.end();
    return `db.${projectRef}.supabase.co:5432`;
  } catch (err) {
    console.log('Direct host connection error:', err.message);
    await directPool.end();
  }

  // Now scan pooler regions
  console.log('\n--- Scanning Pooler Regions ---');
  for (const reg of regions) {
    const poolerHost = `${reg}.pooler.supabase.com`;
    const p = new Pool({
      host: poolerHost,
      port: 6543,
      database: 'postgres',
      user: `postgres.${projectRef}`,
      password: password,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 3000,
    });

    try {
      const res = await p.query('SELECT NOW() as db_time');
      console.log(`🎉 FOUND MATCHING REGION: ${reg}!`);
      console.log('Connected via pooler port 6543!');
      await p.end();
      return reg;
    } catch (err) {
      if (!err.message.includes('tenant/user') && !err.message.includes('ENOTFOUND')) {
        console.log(`Region ${reg} returned:`, err.message);
      }
      await p.end();
    }
  }

  console.log('Could not find matching region automatically.');
  return null;
}

findRegion();
