import dns from 'dns/promises';
import { Pool } from 'pg';
import fs from 'fs';

const projectRef = 'kwatxcvgocrrqcurpwra';
const envContent = fs.readFileSync('.env.local', 'utf-8');
const match = envContent.match(/postgresql:\/\/postgres\.kwatxcvgocrrqcurpwra:(.*?)@/);
const password = match ? match[1] : '';

const apRegions = [
  'aws-0-ap-south-1',
  'aws-0-ap-southeast-1',
  'aws-0-ap-southeast-2',
  'aws-0-ap-northeast-1',
  'aws-0-ap-northeast-2',
  'aws-0-eu-central-1',
  'aws-0-eu-west-1',
  'aws-0-us-east-1',
  'aws-0-us-east-2',
  'aws-0-us-west-1',
];

async function scan() {
  for (const reg of apRegions) {
    const host = `${reg}.pooler.supabase.com`;
    const p = new Pool({
      host,
      port: 6543,
      database: 'postgres',
      user: `postgres.${projectRef}`,
      password,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 3000,
    });
    try {
      const res = await p.query('SELECT 1 as ok');
      console.log(`✅ MATCHED POOLER REGION: ${reg}`);
      await p.end();
      return reg;
    } catch (e) {
      await p.end();
    }
  }
}

scan();
