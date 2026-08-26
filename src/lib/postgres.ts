import { Pool } from 'pg';
import type { Issue, IssueRelation, Label, SavedQuery, User } from '../types';

let pool: Pool | null = null;

export function getPostgresPool(): Pool | null {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || (!connectionString.startsWith('postgres://') && !connectionString.startsWith('postgresql://'))) {
    return null;
  }

  if (!pool) {
    const isSupabase = connectionString.includes('supabase') || connectionString.includes('pooler') || connectionString.includes('sslmode=require');
    pool = new Pool({
      connectionString,
      ssl: isSupabase ? { rejectUnauthorized: false } : false,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });

    pool.on('error', (err) => {
      console.warn('Unexpected error on idle postgres pool client:', err);
    });
  }

  return pool;
}

export async function isPostgresConnected(): Promise<boolean> {
  const p = getPostgresPool();
  if (!p) return false;
  try {
    const res = await p.query('SELECT 1 as ok');
    return (res?.rows?.length ?? 0) > 0;
  } catch (err) {
    console.warn('Postgres connection check failed:', err);
    return false;
  }
}
